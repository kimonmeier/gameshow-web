import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { around, lineCount } from './field';
import game from './server';

const start = (size: 1 | 2 = 1) => {
	const table = playtest(game, { size, settings: { toWin: 1, size: '3' } });
	table.gm('NEXT');
	table.gm('START');
	return table;
};
type Table = ReturnType<typeof start>;
const draw = (table: Table, line: number) => table.send(table.turn()!, 'LINE', line);

describe('Käsekästchen', () => {
	it('kennt die vier Linien um jedes Kästchen', () => {
		expect(lineCount(3)).toBe(24);
		expect(around(3, 0)).toEqual([0, 3, 12, 13]);
		expect(around(3, 8)).toEqual([8, 11, 22, 23]);
		const uses = Array.from({ length: 9 }, (_, box) => around(3, box)).flat();
		expect(new Set(uses).size).toBe(24);
	});

	it('gibt den Zug nach jeder Linie weiter und lässt keine doppelt ziehen', () => {
		const table = start();
		draw(table, 0);
		expect(table.turn()).toBe(table.b);
		draw(table, 0);
		expect(table.turn()).toBe(table.b);
		table.send(table.a, 'LINE', 1);
		expect(table.stage().lines[1]).toBeNull();
	});

	it('gibt das Kästchen und noch einen Zug, im Team dem Partner', () => {
		const table = start(2);
		for (const line of [0, 3, 12]) draw(table, line);
		expect(table.turn()).toBe(table.d);
		draw(table, 13);
		expect(table.stage().boxes[0]).toBe(table.cyan);
		expect(table.turn()).toBe(table.b);
	});

	it('zieht für den Partner nichts, sondern zeigt seinen Vorschlag', () => {
		const table = start(2);
		table.send(table.c, 'LINE', 5);
		expect(table.stage()).toMatchObject({ hint: 5, last: null });
		table.send(table.b, 'LINE', 6);
		expect(table.stage().hint).toBe(5);
		draw(table, 5);
		expect(table.stage()).toMatchObject({ hint: null, last: 5 });
	});

	it('überlässt dem Gamemaster, was nach Ablauf der Zeit passiert', () => {
		const table = start();
		table.gm('LOST');
		expect(table.stage().step).toBe('play');
		table.advance(21_000);
		draw(table, 0);
		expect(table.stage()).toMatchObject({ late: true, last: null });
		table.gm('AGAIN');
		draw(table, 0);
		table.advance(21_000);
		table.gm('LOST');
		expect(table.stage()).toMatchObject({ step: 'decided', winner: null, ahead: null });
		expect(table.points()).toEqual([0, 0]);
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 0]);
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('entscheidet die Runde, sobald jemand mehr als die Hälfte hat', () => {
		const table = start();
		for (let line = 0; line < 24; line++) draw(table, line);
		const { boxes, step } = table.stage();
		const most = Math.max(
			...[table.violett, table.cyan].map(
				(id) => boxes.filter((box: string | null) => box === id).length,
			),
		);
		expect(step).toBe('decided');
		expect(most).toBeGreaterThanOrEqual(5);
	});
});
