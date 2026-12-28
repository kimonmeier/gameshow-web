import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { EventNames, EventParams } from 'socket.io/dist/typed-events';

export type EventType = EventNames<ServerToClientEvents>;
// Define a type for the history entries
export type EventHistoryEntry<Ev extends EventType> = {
	event: Ev;
	args: EventParams<ServerToClientEvents, Ev>;
};
