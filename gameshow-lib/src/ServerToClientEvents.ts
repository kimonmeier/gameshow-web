import type { GenericServerToClientEvents } from './games/generic/GenericServerToClientEvents';
import type { MemoryServerToClientEvents } from './games/memory/MemoryServerToClientEvents';
import type { KartenkundeServerToClientEvents } from './games/kartenkunde/KartenkundeServerToClientEvents';

export interface ServerToClientEvents
	extends GenericServerToClientEvents,
		MemoryServerToClientEvents,
		KartenkundeServerToClientEvents {}
