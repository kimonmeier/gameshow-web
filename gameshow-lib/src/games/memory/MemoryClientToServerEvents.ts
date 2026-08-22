import type { MemoryCardPosition } from './MemoryCardPosition';

/// These events are send by the client and executed on the server
export interface MemoryClientToServerEvents {
	CLICK_CARD: (position: MemoryCardPosition) => void;

	PLAY_NEXT_ROUND: () => void;

	START_MEMORY: (gridLayout: { anzCol: number; anzRows: number }, rounds: number) => void;
}
