import { describe, expect, it } from 'vitest';
import {
	CORRECT_ANSWER_COLOR,
	PLAYER_COLORS,
	colorForIndex,
	colorForPlayer,
	colorForPlayerId
} from './PlayerColor';
import { PLAYER_COLOR_COUNT } from 'gameshow-lib/PlayerColor';
import type { PlayerModel } from './Player';
import type { PlayerId } from 'gameshow-lib/OpaqueTypes';

const roster: PlayerModel[] = [
	{ id: 'a' as PlayerId, name: 'Kimon', link: '', colorIndex: 0 },
	{ id: 'b' as PlayerId, name: 'Raab', link: '', colorIndex: 1 }
];

describe('player palette', () => {
	it('has one colour per slot the server can assign', () => {
		expect(PLAYER_COLORS).toHaveLength(PLAYER_COLOR_COUNT);
	});

	it('gives every slot a distinct colour', () => {
		const values = PLAYER_COLORS.map((entry) => entry.css);
		expect(new Set(values).size).toBe(PLAYER_COLOR_COUNT);
	});

	it('does not reuse the answer colour for a player', () => {
		// The correct-answer marker must never be mistaken for someone's guess.
		expect(PLAYER_COLORS.map((entry) => entry.css)).not.toContain(CORRECT_ANSWER_COLOR);
	});

	it('resolves a slot to its colour', () => {
		expect(colorForIndex(1)).toBe(PLAYER_COLORS[1]);
	});

	it('wraps an out-of-range slot instead of returning undefined', () => {
		expect(colorForIndex(PLAYER_COLOR_COUNT)).toBe(PLAYER_COLORS[0]);
		expect(colorForIndex(-1)).toBe(PLAYER_COLORS[PLAYER_COLOR_COUNT - 1]);
	});

	it('gives the two players facing each other different colours', () => {
		expect(colorForPlayer(roster[0]).css).not.toBe(colorForPlayer(roster[1]).css);
	});

	it('falls back to the first slot for an unknown player', () => {
		expect(colorForPlayer(undefined)).toBe(PLAYER_COLORS[0]);
		expect(colorForPlayerId(roster, 'nobody')).toBe(PLAYER_COLORS[0]);
	});

	it('looks a player up by id', () => {
		expect(colorForPlayerId(roster, 'b' as PlayerId)).toBe(PLAYER_COLORS[1]);
	});

	it('gives the same player the same colour regardless of who is asking', () => {
		// Both clients hold the same roster, so the colour cannot depend on
		// which side of the stage a player happens to be drawn on.
		const fromOwnClient = colorForPlayerId(roster, 'b' as PlayerId);
		const fromOpponentClient = colorForPlayerId([...roster].reverse(), 'b' as PlayerId);

		expect(fromOwnClient).toBe(fromOpponentClient);
	});
});
