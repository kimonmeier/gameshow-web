import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const settings = {
	words: [
		{ hint: 'Grossstadt', word: 'Chemnitz' },
		{ hint: 'Stadt in den USA', word: 'New York' },
		{ hint: 'Planet', word: 'Neptun' },
	],
	toWin: 2,
};
const start = (size: 1 | 2 = 1) => {
	const table = playtest(game, { size, settings });
	table.gm('NEXT');
	return table;
};

/** Lässt die restlichen Buchstaben durchlaufen. */
const reveal = (table: ReturnType<typeof start>) => table.advance(3_000);

describe('Buchstabenraten', () => {
	it('deckt Buchstaben an der richtigen Stelle auf, in ihrer Schreibweise und ohne Lücken', () => {
		const table = start();
		expect(table.stage().text).toBe('');
		for (let shown = 1; shown <= 7; shown++) {
			table.advance(2_500);
			const { text } = table.stage();
			expect(text).toHaveLength(shown);
			expect('Chemnitz').toMatch(new RegExp([...text].join('.*')));
		}
	});

	it('verrät Spielern und Bühne weder Wort noch Länge', () => {
		const table = start();
		table.advance(5_000);
		expect(table.leaked('stage', 'players')).not.toMatch(/chemnitz|"length"|8/i);
		expect(table.master().word).toBe('Chemnitz');
	});

	it('hält beim Buzzern an und zeigt nach dem Urteil zuerst den Rest', () => {
		const table = start();
		table.advance(2_500);
		table.buzz(table.b);
		const { text } = table.stage();
		table.advance(20_000);
		expect(table.stage()).toMatchObject({ step: 'buzzed', answering: table.b, text });

		table.gm('JUDGE', true);
		table.advance(400);
		// Bis zur Auflösung verrät nichts, wie das Urteil lautet.
		expect(table.stage()).toMatchObject({ step: 'rush', right: null, word: null });
		expect(table.stage().text.length).toBeGreaterThan(text.length);
		expect(table.points()).toEqual([0, 0]);
		expect(table.sounds).not.toContain('right');

		reveal(table);
		expect(table.stage()).toMatchObject({ step: 'solved', right: true, word: 'Chemnitz' });
		expect(table.points()).toEqual([0, 1]);
		expect(table.sounds.at(-1)).toBe('right');
	});

	it('gibt bei «Falsch» der Gegenseite den Punkt, auf Wunsch niemandem', () => {
		for (const wrongGivesPoint of [true, false]) {
			const table = playtest(game, { size: 2, settings: { ...settings, wrongGivesPoint } });
			table.gm('NEXT');
			table.buzz(table.c);
			table.gm('JUDGE', false);
			reveal(table);
			expect(table.points()).toEqual([0, wrongGivesPoint ? 1 : 0]);
			expect(table.stage()).toMatchObject({ step: 'solved', right: false });
			expect(table.sounds.at(-1)).toBe('wrong');
		}
	});

	it('sagt zu jedem Buchstaben, als wievielter er kam', () => {
		const table = start();
		table.advance(2_500);
		const [first] = table.stage().text;
		table.advance(5_000);
		const { text, order } = table.stage();
		expect([...order].sort()).toEqual([0, 1, 2]);
		expect(text[order.indexOf(0)]).toBe(first);
	});

	it('zählt Leerzeichen nicht als Buchstaben', () => {
		const table = start();
		table.gm('SKIP');
		reveal(table);
		table.gm('NEXT');
		table.advance(2_500 * 7);
		expect(table.stage().text).toBe('NewYork');
		table.gm('SKIP');
		reveal(table);
		expect(table.stage().word).toBe('New York');
	});

	it('wartet mit dem vollen Wort auf den Gamemaster', () => {
		const table = start();
		table.advance(60_000);
		expect(table.stage()).toMatchObject({ step: 'open', text: 'Chemnitz', word: null });
		table.gm('SKIP');
		reveal(table);
		expect(table.stage()).toMatchObject({ step: 'solved', winner: null, right: null });
	});

	it('ist mit genug Punkten entschieden', () => {
		const table = start();
		for (let i = 0; i < 2; i++) {
			table.buzz(table.a);
			table.gm('JUDGE', true);
			reveal(table);
			table.gm('NEXT');
		}
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('lässt Spieler nicht selbst werten', () => {
		const table = start();
		table.buzz(table.a);
		table.send(table.a, 'JUDGE', true);
		expect(table.points()).toEqual([0, 0]);
	});
});
