import { normalizeColorIndex, type PlayerColorIndex } from 'gameshow-lib/PlayerColor';
import type { PlayerId } from 'gameshow-lib/OpaqueTypes';
import type { PlayerModel } from './Player';

/**
 * A player's visual identity, used everywhere that player appears: their card,
 * their half of the stage gradient, their map marker, their score.
 */
export type PlayerColor = {
	index: PlayerColorIndex;
	/** Human-readable, for tooltips and the gamemaster panel. */
	name: string;
	/** Main colour, as a CSS colour value. */
	css: string;
	/** Readable foreground on top of `css`. */
	contrastCss: string;
};

/**
 * The palette, keyed by the slot the server assigned.
 *
 * Two entries, because the show is a duel - see PLAYER_COLOR_COUNT. They sit
 * far apart on the colour wheel so the two halves of the stage never read as
 * the same side.
 *
 * Deliberately plain CSS values rather than DaisyUI tokens: these are also
 * handed to Leaflet, which builds markers outside the Svelte/Tailwind pipeline
 * and cannot resolve theme variables.
 */
export const PLAYER_COLORS: PlayerColor[] = [
	{ index: 0, name: 'Violett', css: 'oklch(62.7% 0.233 304)', contrastCss: 'oklch(98% 0.01 304)' },
	{ index: 1, name: 'Cyan', css: 'oklch(79.7% 0.134 212)', contrastCss: 'oklch(22% 0.04 212)' }
];

/** Neutral colour for the correct answer, which belongs to no player. */
export const CORRECT_ANSWER_COLOR = 'oklch(84% 0.17 96)';

export function colorForIndex(index: PlayerColorIndex): PlayerColor {
	return PLAYER_COLORS[normalizeColorIndex(index)];
}

export function colorForPlayer(player: PlayerModel | undefined): PlayerColor {
	return colorForIndex(player?.colorIndex ?? 0);
}

/** Looks a player up in a roster and returns their colour. */
export function colorForPlayerId(
	players: PlayerModel[],
	playerId: PlayerId | string | undefined
): PlayerColor {
	return colorForPlayer(players.find((entry) => entry.id === playerId));
}
