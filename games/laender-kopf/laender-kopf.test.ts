import { readFileSync } from 'node:fs';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { cut, flip, lengthOf } from './outline';
import game from './server';

const file = readFileSync(`${import.meta.dirname}/secret/umrisse.json`, 'utf8');
const start = (settings = {}) => {
	const table = playtest(game, { settings, files: { 'umrisse.json': file } });
	table.gm('NEXT');
	return table;
};
const length = (table: ReturnType<typeof start>) =>
	table.stage().lines.reduce((sum: number, line: number[]) => sum + lengthOf(line), 0);

describe('Länder auf dem Kopf', () => {
	it('kennt jedes Land nur einmal und nur geschlossene Umrisse', () => {
		const countries = JSON.parse(file);
		const names = countries.map(({ name }: { name: string }) => name);
		expect(new Set(names).size).toBe(names.length);
		for (const { rings } of countries) {
			for (const ring of rings) expect(ring.slice(0, 2)).toEqual(ring.slice(-2));
		}
	});

	it('schneidet und dreht Linien', () => {
		const line = [0, 0, 10, 0, 10, 10];
		expect(cut([line], 15)).toEqual([[0, 0, 10, 0, 10, 5]]);
		expect(cut([line, line], 25)).toEqual([line, [0, 0, 5, 0]]);
		expect(cut([line], 0)).toEqual([]);
		expect(flip([line], 10, 20)).toEqual([[10, 20, 0, 20, 0, 10]]);
	});

	it('schickt den Umriss in Stücken, Rest und Name bleiben auf dem Server', () => {
		const table = start({ seconds: 10 });
		table.advance(5_000);
		const half = length(table);
		expect(table.stage()).toMatchObject({ complete: false, name: null });
		table.advance(5_000);
		expect(half / length(table)).toBeCloseTo(0.5, 1);
		expect(table.stage()).toMatchObject({ complete: true, turned: false, name: null });
	});

	it('hält beim Buzz an und löst in drei Schritten auf', () => {
		const table = start();
		table.advance(3_000);
		table.buzz(table.a);
		const before = length(table);
		table.advance(20_000);
		expect(length(table)).toBe(before);
		table.gm('JUDGE', true);
		expect(table.master().parts).toEqual(['Ganzen Umriss', 'Richtig herum', 'Namen']);
		table.gm('SHOW', 2);
		expect(table.stage()).toMatchObject({ name: table.master().name, complete: false });
		table.gm('SHOW', 0);
		table.gm('SHOW', 1);
		table.gm('RESULT');
		expect(table.stage()).toMatchObject({ complete: true, turned: true, step: 'solved' });
		expect(table.points()).toEqual([1, 0]);
	});

	it('nimmt nur Länder vom gewählten Kontinent', () => {
		const table = start({ continent: 'OC' });
		expect(['Australien', 'Neuseeland', 'Papua-Neuguinea']).toContain(table.master().name);
		expect(table.stage().left).toBe(2);
	});
});
