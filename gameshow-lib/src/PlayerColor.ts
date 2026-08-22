/**
 * Which colour slot a player owns for the whole show.
 *
 * Assigned by the server so every client agrees: a player must appear in the
 * same colour on their own screen, on their opponent's, and on the public
 * stage. Deriving it client-side from roster order would drift the moment two
 * clients disagreed about that order.
 */
export type PlayerColorIndex = number;

/** How many distinct slots exist before they start repeating. */
export const PLAYER_COLOR_COUNT = 2;

/** Wraps an arbitrary number into a valid slot. */
export function normalizeColorIndex(index: number): PlayerColorIndex {
	return ((index % PLAYER_COLOR_COUNT) + PLAYER_COLOR_COUNT) % PLAYER_COLOR_COUNT;
}
