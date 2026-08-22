import type { MemoryCardPosition } from './MemoryCardPosition';

/**
 * A card's place on the board, as clients are allowed to know it.
 *
 * Deliberately carries no icon: the board is dealt to every connected client,
 * so anything in here is readable from the browser console. The icon only
 * arrives once the card is actually turned over.
 */
export type MemoryCardSlot = {
	position: MemoryCardPosition;
	/** 1-based number printed on the face-down card. */
	label: number;
};
