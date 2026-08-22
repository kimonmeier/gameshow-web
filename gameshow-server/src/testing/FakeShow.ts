import { createInMemoryEventBus } from '@danielemariani/ts-event-bus';
import { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { EventParams } from 'socket.io/dist/typed-events';
import { AppServer, AppSocket } from '../core/App';
import { BrainBattleEventBus, EventDeclaration } from '../eventbus/Events';
import { HistoryManager } from '../core/HistoryManager';
import PlayerManager, { Player } from '../core/PlayerManager';
import { EventType } from '../core/EventTypes';
import { SocketRole } from '../core/Authorization';
import { FakeClock } from '../core/Clock';
import { GameContext, GameInstance } from '../core/GameContext';
import { createGameContext } from '../core/createGameContext';

/**
 * One event a manager pushed towards clients, in the order it was sent.
 */
export type RecordedEmit = {
	event: EventType;
	args: unknown[];
	/** Room the event went to, or undefined when it was broadcast to everyone. */
	target?: string | string[];
};

/**
 * Records everything a game emits, so tests can assert on the conversation
 * instead of on internal state.
 */
export class EmitRecorder {
	public readonly emits: RecordedEmit[] = [];

	public record(event: EventType, args: unknown[], target?: string | string[]): void {
		this.emits.push({ event, args, target });
	}

	/** Every event of the given name, in order. */
	public of(event: EventType): RecordedEmit[] {
		return this.emits.filter((entry) => entry.event === event);
	}

	/** Args of the first occurrence of an event, or undefined if it never fired. */
	public firstArgsOf(event: EventType): unknown[] | undefined {
		return this.of(event)[0]?.args;
	}

	public count(event: EventType): number {
		return this.of(event).length;
	}

	public sent(event: EventType): boolean {
		return this.count(event) > 0;
	}

	/** Names of all recorded events, handy for a quick order assertion. */
	public get names(): EventType[] {
		return this.emits.map((entry) => entry.event);
	}

	public clear(): void {
		this.emits.length = 0;
	}
}

/**
 * Stand-in for a connected socket. Tests drive a manager by calling
 * `fire(event, ...args)`, which invokes whatever handler the manager
 * registered in `registerSocket`.
 */
export class FakeSocket {
	private readonly handlers = new Map<string, (...args: any[]) => void>();

	public readonly id: string;
	public readonly data: { role: SocketRole; playerId?: PlayerId };

	constructor(role: SocketRole = 'player', playerId?: PlayerId) {
		this.id = `socket-${Math.random().toString(36).slice(2, 8)}`;
		this.data = { role, playerId };
	}

	public on(event: string, handler: (...args: any[]) => void): this {
		this.handlers.set(event, handler);
		return this;
	}

	public join(): void {}

	/** Simulate the client sending an event to the server. */
	public fire(event: string, ...args: unknown[]): void {
		const handler = this.handlers.get(event);

		if (!handler) {
			throw new Error(
				`No handler registered for "${event}". Registered: ${[...this.handlers.keys()].join(', ')}`,
			);
		}

		handler(...args);
	}

	public has(event: string): boolean {
		return this.handlers.has(event);
	}

	public asAppSocket(): AppSocket {
		return this as unknown as AppSocket;
	}
}

class FakeHistoryManager {
	constructor(private readonly recorder: EmitRecorder) {}

	public SendAndSaveToHistory<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	): void {
		this.recorder.record(ev, args as unknown[]);
	}

	public SaveToHistory<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	): void {
		this.recorder.record(ev, args as unknown[]);
	}

	public registerSocket(): void {}
	public unregisterSocket(): void {}
}

/**
 * A show wired up entirely in memory: real PlayerManager, real event bus, fake
 * transport and a clock that only moves when a test says so.
 */
export class FakeShow {
	public readonly recorder = new EmitRecorder();
	public readonly eventbus: BrainBattleEventBus;
	public readonly playerManager: PlayerManager;
	public readonly historyManager: HistoryManager;
	public readonly connection: AppServer;
	public readonly clock: FakeClock;

	private nextPlayerNumber = 1;
	/** Who currently holds control, as the show core would report it. */
	public controlHolders: PlayerId[] = [];
	/**
	 * Where the game contexts read control from. Defaults to the array above so
	 * a unit test can just call giveControl; an integration test can point it
	 * at a real ShowManager so SWAP_CONTROLS actually moves the turn.
	 */
	private controlProvider: () => PlayerId[] = () => this.controlHolders;

	constructor() {
		this.eventbus = createInMemoryEventBus<EventDeclaration>();
		this.clock = new FakeClock();
		this.historyManager = new FakeHistoryManager(this.recorder) as unknown as HistoryManager;

		// Minimal socket.io Server surface: broadcast emit plus room-targeted emit.
		const recorder = this.recorder;
		this.connection = {
			emit: (event: EventType, ...args: unknown[]) => {
				recorder.record(event, args);
				return true;
			},
			to: (target: string | string[]) => ({
				emit: (event: EventType, ...args: unknown[]) => {
					recorder.record(event, args, target);
					return true;
				},
			}),
		} as unknown as AppServer;

		this.playerManager = new PlayerManager(this.connection, this.historyManager, this.clock);
	}

	/** A GameContext wired to this fake show, as a game module would receive. */
	public contextFor(id: string): GameContext {
		return createGameContext(id as GameId, {
			connection: this.connection,
			playerManager: this.playerManager,
			historyManager: this.historyManager,
			eventbus: this.eventbus,
			clock: this.clock,
			controlHolders: () => this.controlProvider(),
		});
	}

	/**
	 * Adds a player straight into the PlayerManager and returns their id.
	 */
	public addPlayer(name?: string): PlayerId {
		const id = `player-${this.nextPlayerNumber++}` as PlayerId;
		const playerName = name ?? id;

		// PlayerManager.addPlayer is private; go through the socket handler it
		// exposes so the test exercises the same path production does.
		const socket = new FakeSocket('player', id);
		this.playerManager.registerSocket(socket.asAppSocket(), id);
		socket.fire('PLAYER_CONNECTING', playerName, `https://example.invalid/${playerName}`, () => {});

		return id;
	}

	public players(): Player[] {
		return this.playerManager.getPlayers();
	}

	/** Connect a manager to a fresh player socket - no show-control rights. */
	public connect(
		manager: { registerSocket: (socket: any, uuid: PlayerId) => void },
		playerId: PlayerId,
	): FakeSocket {
		const socket = new FakeSocket('player', playerId);
		manager.registerSocket(socket, playerId);
		return socket;
	}

	/** Connect a manager to a socket that passed the gamemaster handshake. */
	public connectGamemaster(
		manager: { registerSocket: (socket: any, uuid: PlayerId) => void },
		playerId?: PlayerId,
	): FakeSocket {
		const id = playerId ?? ('gamemaster' as PlayerId);
		const socket = new FakeSocket('gamemaster', id);
		manager.registerSocket(socket, id);
		return socket;
	}

	/** Read control from a real ShowManager instead of the local array. */
	public useControlFrom(provider: () => PlayerId[]): void {
		this.controlProvider = provider;
	}

	/** Hand a player control, so a turn-based game accepts their input. */
	public giveControl(...playerIds: PlayerId[]): void {
		this.controlHolders = [...new Set([...this.controlHolders, ...playerIds])];
	}

	public takeControl(playerId: PlayerId): void {
		this.controlHolders = this.controlHolders.filter((id) => id !== playerId);
	}

	/** Move the show's clock forward, firing anything scheduled. */
	public advance(ms: number): void {
		this.clock.advance(ms);
	}
}

/**
 * Builds a game module's instance against a fake show, which is the normal
 * way to unit test a game.
 */
export function createGameUnderTest<T extends GameInstance>(
	show: FakeShow,
	id: string,
	factory: (context: GameContext) => T,
): T {
	return factory(show.contextFor(id));
}
