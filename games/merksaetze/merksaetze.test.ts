import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = () => {
	const table = playtest(game, { settings: { texts: [{ text: 'Der Hund frisst  Käse.' }] } });
	table.gm('NEXT');
	return table;
};

describe('Merksätze', () => {
	it('zeigt den Text, bis jemand buzzert, dann ist er für alle weg', () => {
		const table = start();
		expect(table.stage().words).toEqual(['Der', 'Hund', 'frisst', 'Käse.']);
		table.buzz(table.a);
		for (const view of [table.stage(), table.player(table.a), table.player(table.b)]) {
			expect(view.words).toEqual([null, null, null, null]);
		}
		expect(table.master().words[3]).toBe('Käse.');
	});

	it('zeigt richtige Wörter, sobald der Gamemaster sie anklickt', () => {
		const table = start();
		table.gm('SAID', 2);
		expect(table.stage().said).toBe(0);
		table.buzz(table.a);
		table.gm('SAID', 2);
		expect(table.stage().words).toEqual(['Der', 'Hund', null, null]);
		table.gm('JUDGE', false);
		expect(table.stage().mistake).toBeNull();
		table.gm('RESULT');
		expect(table.stage()).toMatchObject({ mistake: 2, words: ['Der', 'Hund', null, null] });
		expect(table.points()).toEqual([0, 1]);
	});

	it('gibt zwei Punkte für einen fehlerfreien Text', () => {
		const table = start();
		table.buzz(table.b);
		table.gm('SAID', 4);
		table.gm('JUDGE', true);
		table.gm('SHOW', 0);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 2]);
		expect(table.stage()).toMatchObject({ mistake: null, step: 'solved' });
	});
});
