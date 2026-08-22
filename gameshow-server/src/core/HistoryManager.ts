import { AppServer, AppSocket } from './App';
import { EventParams } from 'socket.io/dist/typed-events';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { BasicManager } from './BasicManager';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { EventHistoryEntry, EventType } from './EventTypes';

/** Keeps the log bounded so a long show cannot grow it without limit. */
const MAX_HISTORY_ENTRIES = 5_000;

/**
 * Append-only log of everything the server broadcast.
 *
 * This is no longer how clients catch up - that is STATE_SYNC's job. The log
 * exists for the gamemaster's benefit: reviewing what happened, and as the
 * foundation for a rewind control.
 */
export class HistoryManager implements BasicManager {
	private readonly connection: AppServer;
	private eventHistory: EventHistoryEntry<any>[] = [];

	public constructor(connection: AppServer) {
		this.connection = connection;
	}

	public registerSocket(socket: AppSocket, uuid: PlayerId): void {
		// Deliberately empty. Replaying the log at every new socket re-fired
		// every sound and screen transition of the show so far; joining clients
		// get a STATE_SYNC snapshot instead.
	}

	public unregisterSocket(Socket: AppSocket, uuid: PlayerId): void {}

	public SendAndSaveToHistory<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.SaveToHistory(ev, ...args);
		this.connection.emit(ev, ...args);
	}

	public SaveToHistory<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.eventHistory.push({
			event: ev,
			args: args,
		});

		if (this.eventHistory.length > MAX_HISTORY_ENTRIES) {
			this.eventHistory = this.eventHistory.slice(-MAX_HISTORY_ENTRIES);
		}
	}

	/** Everything recorded so far, oldest first. */
	public get entries(): ReadonlyArray<EventHistoryEntry<any>> {
		return this.eventHistory;
	}

	public get size(): number {
		return this.eventHistory.length;
	}

	public clear(): void {
		this.eventHistory = [];
	}
}
