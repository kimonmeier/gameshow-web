import { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';
import { EventParams } from 'socket.io/dist/typed-events';
import { AppServer, AppSocket } from './App';
import { EventType } from './EventTypes';
import { GameContext, PlayerApi } from './GameContext';
import { HistoryManager } from './HistoryManager';
import PlayerManager from './PlayerManager';
import { BrainBattleEventBus } from '../eventbus/Events';
import { Clock } from './Clock';
import { GAMEMASTER_ROOM, gamemasterOnly } from './Authorization';

/**
 * Narrows PlayerManager down to the read/score surface games are allowed.
 */
export function createPlayerApi(
	playerManager: PlayerManager,
	controlHolders: () => PlayerId[],
): PlayerApi {
	return {
		all: () => playerManager.getPlayers(),
		connected: () => playerManager.getPlayers().filter((player) => player.connected),
		hasControl: (playerId) => controlHolders().includes(playerId),
		getGamePoints: (playerId) => playerManager.getGamePoints(playerId),
		setGamePoints: (playerId, points) => playerManager.setGamePoints(playerId, points),
		addGamePoints: (playerId, delta) =>
			playerManager.setGamePoints(playerId, playerManager.getGamePoints(playerId) + delta),
		getSubGamePoints: (playerId) => playerManager.getSubGamePoints(playerId),
		setSubGamePoints: (playerId, points) => playerManager.setSubGamePoints(playerId, points),
	};
}

export type GameContextDependencies = {
	connection: AppServer;
	playerManager: PlayerManager;
	historyManager: HistoryManager;
	eventbus: BrainBattleEventBus;
	clock: Clock;
	/**
	 * Who may act right now. A function rather than a value because control
	 * changes throughout a game and the context is built once.
	 */
	controlHolders: () => PlayerId[];
};

/**
 * Builds the single object a game module is handed at construction.
 */
export function createGameContext(id: GameId, deps: GameContextDependencies): GameContext {
	const players = createPlayerApi(deps.playerManager, deps.controlHolders);

	return {
		id,
		players,
		bus: deps.eventbus,
		clock: deps.clock,

		emit<Ev extends EventType>(ev: Ev, ...args: EventParams<ServerToClientEvents, Ev>): void {
			deps.historyManager.SendAndSaveToHistory(ev, ...args);
		},

		emitTo<Ev extends EventType>(
			targets: PlayerId[],
			ev: Ev,
			...args: EventParams<ServerToClientEvents, Ev>
		): void {
			deps.connection.to(targets).emit(ev, ...args);
		},

		emitToGamemaster<Ev extends EventType>(
			ev: Ev,
			...args: EventParams<ServerToClientEvents, Ev>
		): void {
			deps.connection.to(GAMEMASTER_ROOM).emit(ev, ...args);
		},

		gamemasterOnly<Ev extends keyof ClientToServerEvents>(
			socket: AppSocket,
			event: Ev,
			handler: ClientToServerEvents[Ev],
		): ClientToServerEvents[Ev] {
			return gamemasterOnly(
				socket,
				String(event),
				handler as (...args: unknown[]) => void,
			) as ClientToServerEvents[Ev];
		},
	};
}
