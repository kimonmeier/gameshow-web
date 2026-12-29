import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const settings = {
	questions: [
		{ question: 'Tunnel?', answer: 57.1, unit: 'km', decimals: 1 },
		{ question: 'Zähne?', answer: 42, unit: '', decimals: 0 },
		{ question: 'Turm?', answer: 330, unit: 'm', decimals: 0 },
		{ question: 'Berg?', answer: 4478, unit: 'm', decimals: 0 },
	],
	toWin: 2,
};
const start = (size: 1 | 2 = 1) => {
	const table = playtest(game, { size, settings });
	table.gm('NEXT');
	return table;
};
const guess = (table: ReturnType<typeof start>, values: number[]) =>
	values.forEach((value, i) => {
		table.send(table.ids[i], 'GUESS', value);
		table.send(table.ids[i], 'LOCK');
	});

describe('Schätzen', () => {
	it('gibt der besten Zahl den Punkt für ihr Team', () => {
		const table = start(2);
		guess(table, [48, 66, 61, 70]);
		expect(table.stage()).toMatchObject({ step: 'guesses', answer: null });
		expect(table.points()).toEqual([0, 0]);
		table.advance(3_500);
		expect(table.stage()).toMatchObject({ answer: 57.1, nearest: [table.c] });
		expect(table.points()).toEqual([1, 0]);
	});

	it('gibt bei gleichem Abstand beiden einen Punkt, trotz Kommazahlen', () => {
		const table = start();
		guess(table, [57, 57.2]);
		table.advance(3_500);
		expect(table.points()).toEqual([1, 1]);
	});

	it('zeigt vor der Auflösung keine Zahl der anderen', () => {
		const table = start();
		table.send(table.a, 'GUESS', 12345);
		table.send(table.a, 'LOCK');
		expect(JSON.stringify([table.player(table.b), table.stage()])).not.toMatch(/12345|57\.1/);
		expect(table.player(table.b).locked).toEqual([table.a]);
	});

	it('nimmt den letzten Entwurf, wenn die Zeit abläuft', () => {
		const table = start();
		table.send(table.a, 'GUESS', 50);
		table.send(table.a, 'GUESS', 55);
		table.advance(20_000);
		expect(table.stage().guesses).toEqual([{ player: table.a, value: 55 }]);
	});

	it('rundet auf die vorgegebenen Nachkommastellen und lehnt Unsinn ab', () => {
		const table = start();
		table.send(table.a, 'GUESS', 57.149);
		expect(table.player(table.a).mine).toBe(57.1);
		table.send(table.a, 'GUESS', 'viel');
		table.send(table.a, 'GUESS', Infinity);
		expect(table.player(table.a).mine).toBe(57.1);
	});

	it('geht weiter, wenn beide gleichzeitig am Ziel sind', () => {
		const table = start();
		for (const value of [57.1, 42]) {
			guess(table, [value, value]);
			table.advance(3_500);
			table.gm('NEXT');
		}
		expect(table.points()).toEqual([2, 2]);
		expect(table.over()).toBeNull();
		guess(table, [330, 1]);
		table.advance(3_500);
		expect(table.over()).toEqual({ winner: table.violett });
	});
});
