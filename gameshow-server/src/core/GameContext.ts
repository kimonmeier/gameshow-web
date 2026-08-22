import { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';
import { EventParams } from 'socket.io/dist/typed-events';
import { AppSocket } from './App';
import { EventType } from './EventTypes';
import { BrainBattleEventBus } from '../eventbus/Events';
import { Clock } from './Clock';

/**
 * The slice of player state a game is allowed to touch.
 *
 * Deliberately narrower than PlayerManager: a game can read the roster and
 * move points, but cannot add or remove players or reset the show.
 */
export interface PlayerApi {
	all(): { id: PlayerId; name: string; link: string; connected: boolean }[];

	/** Players who are actually reachable right now. */
	connected(): { id: PlayerId; name: string; link: string; connected: boolean }[];

	/**
	 * Whether this player is currently allowed to act.
	 *
	 * A game that is turn-based must check this before accepting input: the
	 * client only disables its buttons, which stops nobody with a console open.
	 */
	hasControl(playerId: PlayerId): boolean;
	getGamePoints(playerId: PlayerId): number;
	setGamePoints(playerId: PlayerId, points: number): void;
	addGamePoints(playerId: PlayerId, delta: number): void;
	getSubGamePoints(playerId: PlayerId): number;
	setSubGamePoints(playerId: PlayerId, points: number): void;
}

/**
 * Everything a game module is given at construction.
 *
 * This is the whole coupling surface for a game: it talks to clients through
 * `emit*`, to the show through `bus`, to the scoreboard through `players`, and
 * schedules through `clock`. A game that reaches for anything else is a sign
 * the context is missing something.
 */
export interface GameContext {
	/** Stable identifier of the game this context belongs to. */
	readonly id: GameId;

	readonly players: PlayerApi;
	readonly bus: BrainBattleEventBus;
	readonly clock: Clock;

	/** Broadcast to every connected client and record it for late joiners. */
	emit<Ev extends EventType>(ev: Ev, ...args: EventParams<ServerToClientEvents, Ev>): void;

	/** Send to specific players only. Not recorded in history. */
	emitTo<Ev extends EventType>(
		targets: PlayerId[],
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	): void;

	/** Send to the gamemaster panel only. Not recorded in history. */
	emitToGamemaster<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	): void;

	/** Wrap a socket handler so only the gamemaster can trigger it. */
	gamemasterOnly<Ev extends keyof ClientToServerEvents>(
		socket: AppSocket,
		event: Ev,
		handler: ClientToServerEvents[Ev],
	): ClientToServerEvents[Ev];
}

/**
 * A running game. One of these exists per game module for the life of the show.
 */
export interface GameInstance {
	/** Wire this game's client events onto a newly connected socket. */
	registerSocket(socket: AppSocket, playerId: PlayerId): void;

	/** Optional cleanup when a socket goes away. */
	unregisterSocket?(socket: AppSocket, playerId: PlayerId): void;

	/**
	 * Current state, for a client that just joined or reconnected.
	 *
	 * Returning undefined means "this game has nothing in progress". Whatever
	 * comes back is sent as a single STATE_SYNC payload rather than replaying
	 * the game's entire event history.
	 */
	getSnapshot?(): unknown | undefined;
}

/**
 * What a game folder must export to be part of the show.
 *
 * Adding a game means writing one of these and listing it in the registry -
 * nothing in core/ should ever need to know the game exists.
 */
export interface ServerGameModule {
	/** Must match the client module's id. */
	readonly id: GameId;

	/** Shown in the gamemaster's game picker. */
	readonly displayName: string;

	create(context: GameContext): GameInstance;
}
