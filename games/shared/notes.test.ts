import type { GameContext, PlayerId, TeamId, Viewer } from 'gameshow-sdk';
import { describe, expect, it } from 'vitest';
import { createNotes } from './notes';

const ctx = {
	teams: { of: (player: string) => ({ id: player === 'anna' ? 'violett' : 'cyan' }) },
} as unknown as GameContext;
const anna = 'anna' as PlayerId;
const as = (team: string): Viewer => ({ role: 'player', id: anna, team: team as TeamId });

describe('Notizen', () => {
	it('sieht nur das eigene Team, und der Gamemaster', () => {
		const notes = createNotes(ctx);
		expect(notes.onMessage('NOTE', '1902?', anna)).toBe(true);
		expect(notes.view(as('violett'))).toEqual({ violett: '1902?' });
		expect(notes.view(as('cyan'))).toEqual({});
		expect(notes.view({ role: 'stage' })).toEqual({});
		expect(notes.view({ role: 'gamemaster' })).toEqual({ violett: '1902?' });
	});

	it('zeigt sie auf Wunsch auf der Bühne', () => {
		const notes = createNotes(ctx, { stage: true });
		notes.onMessage('NOTE', 'Kiwi', anna);
		expect(notes.view({ role: 'stage' })).toEqual({ violett: 'Kiwi' });
		notes.clear();
		expect(notes.view({ role: 'stage' })).toEqual({});
	});
});
