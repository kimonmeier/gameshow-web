import { Server, Socket } from 'socket.io';
import PlayerManager from './PlayerManager';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { randomUUID } from 'crypto';
import { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
import { HistoryManager } from './HistoryManager';
import { ShowManager } from './ShowManager';
import { BrainBattleEventBus, EventDeclaration } from '../eventbus/Events';
import { createInMemoryEventBus } from '@danielemariani/ts-event-bus';
import { Clock, ShowClock } from './Clock';
import { GameInstance } from './GameContext';
import { createGameContext } from './createGameContext';
import { assertUniqueGameIds, serverGameModules } from '../games/registry';
import {
	GAMEMASTER_ROOM,
	SocketRole,
	installAuthentication,
	isGamemaster,
	resolveGamemasterSecret,
} from './Authorization';
import { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';

export type SocketData = {
	role: SocketRole;
	playerId: PlayerId;
};

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

const PORT = Number(process.env.PORT ?? 3001);

export default class App {
	private readonly WebSocket: AppServer;
	private readonly PlayerManager: PlayerManager;
	private readonly HistoryManager: HistoryManager;
	private readonly ShowManager: ShowManager;
	private readonly Eventbus: BrainBattleEventBus;
	private readonly Clock: Clock;
	/** One live instance per registered game module, keyed by module id. */
	private readonly Games: Map<GameId, GameInstance> = new Map();

	public constructor() {
		assertUniqueGameIds();

		this.Eventbus = createInMemoryEventBus<EventDeclaration>();
		this.Clock = new ShowClock();

		this.WebSocket = new Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>({
			connectionStateRecovery: {},
		});

		installAuthentication(this.WebSocket, resolveGamemasterSecret());

		this.HistoryManager = new HistoryManager(this.WebSocket);
		this.PlayerManager = new PlayerManager(this.WebSocket, this.HistoryManager, this.Clock);
		this.ShowManager = new ShowManager(
			this.WebSocket,
			this.PlayerManager,
			this.HistoryManager,
			this.Eventbus,
			this.Clock,
		);

		// Games are built from the registry - core never names one directly.
		for (const module of serverGameModules) {
			const context = createGameContext(module.id, {
				connection: this.WebSocket,
				playerManager: this.PlayerManager,
				historyManager: this.HistoryManager,
				eventbus: this.Eventbus,
				clock: this.Clock,
				// The show core owns control; games read it to police their own turns.
				controlHolders: () => this.ShowManager.controlHolders,
			});

			this.Games.set(module.id, module.create(context));
		}

		// The show core asks each game for its slice when building a snapshot.
		this.ShowManager.attachGames(this.Games);

		console.log(
			`Loaded ${this.Games.size} game module(s): ` +
				serverGameModules.map((module) => module.id).join(', '),
		);
	}

	public startApp(): void {
		console.log('Websocket wurde gestartet!');

		this.WebSocket.on('connect', async (socket) => {
			const userId = randomUUID() as PlayerId;
			socket.data.playerId = userId;
			socket.join(userId);

			// Gamemaster sockets get their own room so managers can address the
			// control panel without broadcasting to players and the public screen.
			if (isGamemaster(socket)) {
				socket.join(GAMEMASTER_ROOM);
				console.log('Gamemaster connected');
			}

			socket.on('disconnect', (reason) => {
				console.log('Player disconnected because: ', reason);

				this.PlayerManager.unregisterSocket(socket, userId);
				this.ShowManager.unregisterSocket(socket, userId);

				for (const game of this.Games.values()) {
					game.unregisterSocket?.(socket, userId);
				}
			});

			this.PlayerManager.registerSocket(socket, userId);
			this.HistoryManager.registerSocket(socket, userId);
			this.ShowManager.registerSocket(socket, userId);

			for (const game of this.Games.values()) {
				game.registerSocket(socket, userId);
			}

			// One message with where things stand, instead of replaying the
			// whole event log at every arrival.
			this.ShowManager.sendSnapshotTo(socket);
		});

		this.WebSocket.listen(PORT);
		console.log(`Listening on port ${PORT}`);
	}

	public stopApp(): void {
		this.WebSocket.close();
	}
}
