import type { MemoryCardPosition } from 'gameshow-lib/games/memory/MemoryCardPosition';
import type { MemoryCardSlot } from 'gameshow-lib/games/memory/MemoryCardSlot';
import type { MemoryIcon } from 'gameshow-lib/games/memory/MemoryIcon';
import type { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
import { writable } from 'svelte/store';

/** Stable key for a board position, for icon lookup. */
export function positionKey(position: MemoryCardPosition): string {
	return `${position.x},${position.y}`;
}

export function samePosition(a: MemoryCardPosition, b: MemoryCardPosition): boolean {
	return a.x === b.x && a.y === b.y;
}

/**
 * The board as the client knows it: where the cards are and what number each
 * face-down card shows. No icons - see revealedIcons.
 */
export const memorySlots = writable<MemoryCardSlot[]>([]);

/**
 * Icons the server has actually revealed, keyed by position.
 *
 * Only ever filled from CARD_OPENED / CARDS_MATCHED, so this holds exactly
 * what has already been shown on screen - never the unturned cards.
 */
export const revealedIcons = writable<Record<string, MemoryIcon>>({});

/** Positions of the cards currently face up. */
export const openCards = writable<MemoryCardPosition[]>([]);

/** Positions of cards that were matched and stay face up. */
export const matchedCards = writable<MemoryCardPosition[]>([]);

export const currentGamePhase = writable<MemoryPhase>();

export const memoryAnzCol = writable(6);
export const memoryAnzRows = writable(4);
export const memoryAnzRounds = writable(3);

/** Rounds still to play, as reported by the server. */
export const roundsRemaining = writable(0);
