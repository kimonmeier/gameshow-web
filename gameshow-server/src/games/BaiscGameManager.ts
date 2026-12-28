import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';
import { EventParams } from 'socket.io/dist/typed-events';
import { AppSocket } from '../core/App';
import { EventType } from '../core/EventTypes';
import { GameContext, GameInstance, PlayerApi } from '../core/GameContext';
import { Clock } from '../core/Clock';
import { BrainBattleEventBus } from '../eventbus/Events';

/**
 * Convenience base class for game modules.
 *
 * A game does not have to extend this - implementing GameInstance is enough -
 * but it saves repeating the emit and guard plumbing.
 */
export abstract class BasicGameManager implements GameInstance {
	protected readonly ctx: GameContext;

	public constructor(context: GameContext) {
		this.ctx = context;
	}

	public abstract registerSocket(socket: AppSocket, uuid: PlayerId): void;

	public unregisterSocket(socket: AppSocket, uuid: PlayerId): void {}

	/** Override to let reconnecting clients catch up without an event replay. */
	public getSnapshot(): unknown | undefined {
		return undefined;
	}

	protected get players(): PlayerApi {
		return this.ctx.players;
	}

	protected get eventbus(): BrainBattleEventBus {
		return this.ctx.bus;
	}

	protected get clock(): Clock {
		return this.ctx.clock;
	}

	/** Broadcast to everyone and record for late joiners. */
	protected sendMessage<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.ctx.emit(ev, ...args);
	}

	protected sendMessageToSomePlayers<Ev extends EventType>(
		ev: Ev,
		targets: PlayerId[],
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.ctx.emitTo(targets, ev, ...args);
	}

	protected sendMessageToGameMaster<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.ctx.emitToGamemaster(ev, ...args);
	}

	/**
	 * Binds the gamemaster guard to one socket so `registerSocket` reads as
	 * `.on('EVENT', gm('EVENT', handler))`.
	 *
	 * Everything that drives the show must go through this. Player-initiated
	 * events (buzzing, picking a card, placing a guess) stay unwrapped.
	 */
	protected gamemasterGuard(socket: AppSocket) {
		return <Ev extends keyof ClientToServerEvents>(
			event: Ev,
			handler: ClientToServerEvents[Ev],
		): ClientToServerEvents[Ev] => this.ctx.gamemasterOnly(socket, event, handler);
	}
}
