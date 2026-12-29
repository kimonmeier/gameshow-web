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

describe('Buchstabenraten', () => {
	it('deckt Buchstaben an der richtigen Stelle auf, klein und ohne Lücken', () => {
		const table = start();
		expect(table.stage().text).toBe('');
		for (let shown = 1; shown <= 7; shown++) {
			table.advance(2_500);
			const { text } = table.stage();
			expect(text).toHaveLength(shown);
			expect('chemnitz').toMatch(new RegExp([...text].join('.*')));
		}
	});

	it('verrät Spielern und Bühne weder Wort noch Länge', () => {
		const table = start();
		table.advance(5_000);
		expect(table.leaked('stage', 'players')).not.toMatch(/chemnitz|"length"|8/i);
		expect(table.master().word).toBe('Chemnitz');
	});

	it('hält beim Buzzern an und wertet «Richtig»', () => {
		const table = start();
		table.advance(2_500);
		table.buzz(table.b);
		expect(table.stage().answering).toBe(table.b);
		const { text } = table.stage();
		table.advance(20_000);
		expect(table.stage().text).toBe(text);
		table.gm('JUDGE', true);
		expect(table.points()).toEqual([0, 1]);
		expect(table.stage().word).toBe('Chemnitz');
	});

	it('sperrt nach «Falsch» das ganze Team für dieses Wort', () => {
		const table = start(2);
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.buzz(table.c);
		expect(table.stage().answering).toBeNull();
		table.buzz(table.d);
		expect(table.stage().answering).toBe(table.d);
		table.gm('JUDGE', false);
		expect(table.stage()).toMatchObject({ solved: true, winner: null });
		expect(table.points()).toEqual([0, 0]);
	});

	it('beginnt beim nächsten Wort wieder mit allen', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.buzz(table.b);
		table.gm('JUDGE', true);
		table.gm('NEXT');
		table.buzz(table.a);
		expect(table.stage().answering).toBe(table.a);
	});

	it('zählt Leerzeichen nicht als Buchstaben', () => {
		const table = start();
		table.gm('SKIP');
		table.gm('NEXT');
		table.advance(2_500 * 7);
		expect(table.stage().text).toBe('newyork');
	});

	it('löst auf, wenn niemand buzzert', () => {
		const table = start();
		table.advance(2_500 * 8 + 8_000);
		expect(table.stage()).toMatchObject({ solved: true, winner: null });
	});

	it('ist mit genug Punkten entschieden', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('JUDGE', true);
		table.gm('NEXT');
		table.buzz(table.a);
		table.gm('JUDGE', true);
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('lässt Spieler nicht selbst werten', () => {
		const table = start();
		table.buzz(table.a);
		table.send(table.a, 'JUDGE', true);
		expect(table.points()).toEqual([0, 0]);
	});
});
