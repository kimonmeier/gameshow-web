import type { GenericClientToServerEvents } from './games/generic/GenericClientToServerEvents';
import type { MemoryClientToServerEvents } from './games/memory/MemoryClientToServerEvents';
import type { KartenkundeClientToServerEvents } from './games/kartenkunde/KartenkundeClientToServerEvents';

export interface ClientToServerEvents
	extends GenericClientToServerEvents,
		MemoryClientToServerEvents,
		KartenkundeClientToServerEvents {}
