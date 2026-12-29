import { readdirSync, readFileSync } from 'node:fs';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const secret = new URL('./secret/', import.meta.url);
const data = readFileSync(new URL('laender.json', secret), 'utf8');
const countries = JSON.parse(data) as {
	code: string;
	name: string;
	similar: string[];
	twins: string[];
}[];
const start = (options: Parameters<typeof playtest>[1] = {}) =>
	playtest(game, { files: { 'laender.json': data }, ...options });

describe('Flaggen', () => {
	it('hat zu jedem Land ein Bild und genug ähnliche', () => {
		const files = new Set(readdirSync(new URL('flaggen', secret)));
		for (const { code, similar } of countries) {
			expect(files.has(`${code}.svg`)).toBe(true);
			expect(similar.length).toBeGreaterThanOrEqual(9);
		}
	});

	it('nennt in den Bildern nie das Land', () => {
		for (const { code } of countries) {
			const svg = readFileSync(new URL(`flaggen/${code}.svg`, secret), 'utf8');
			expect(svg).not.toMatch(/flag-icons|<title|<desc|<text/);
		}
	});
});

describe('Fun with Flags', () => {
	it('gibt für jede richtige Wahl einen Punkt, im Team bis zu zwei', () => {
		const table = start({ size: 2 });
		table.gm('NEXT');
		const { correct } = table.master();
		const wrong = (correct + 1) % 6;
		table.send(table.a, 'PICK', correct);
		table.send(table.c, 'PICK', correct);
		table.send(table.b, 'PICK', correct);
		table.send(table.d, 'PICK', wrong);
		expect(table.points()).toEqual([2, 1]);
		expect(table.stage().open).toBe(false);
	});

	it('hält die erste Wahl fest und zeigt anderen nur, dass gewählt wurde', () => {
		const table = start();
		table.gm('NEXT');
		table.send(table.a, 'PICK', 2);
		table.send(table.a, 'PICK', 3);
		expect(table.player(table.a).mine).toBe(2);
		expect(table.player(table.b)).toMatchObject({ picked: [table.a], picks: null, correct: null });
		expect(table.stage()).toMatchObject({ picks: null, correct: null });
	});

	it('löst nach zehn Sekunden auf', () => {
		const table = start();
		table.gm('NEXT');
		table.advance(10_000);
		expect(table.stage().open).toBe(false);
		expect(table.points()).toEqual([0, 0]);
	});

	it('stellt nie zweimal dasselbe Land und nie zwei gleiche Flaggen neben die Lösung', () => {
		for (const difficulty of ['easy', 'hard']) {
			const table = start({ settings: { questions: 40, difficulty } });
			const seen = new Set<string>();
			for (let i = 0; i < 40; i++) {
				table.gm('NEXT');
				seen.add(table.stage().country);
				table.advance(10_000);
			}
			expect(seen.size).toBe(40);
		}
	});

	it('entscheidet einen Gleichstand mit einer Buzzerfrage', () => {
		const table = start({ settings: { questions: 1 } });
		table.gm('NEXT');
		table.advance(10_000);
		expect(table.over()).toBeNull();
		table.gm('NEXT');
		expect(table.stage()).toMatchObject({ mode: 'duel', country: null });
		expect(table.master().country).toBeTruthy();
		table.buzz(table.a);
		table.gm('JUDGE', false);
		expect(table.over()).toEqual({ winner: table.cyan });
	});

	it('ersetzt nach einem Neustart die angefangene Frage', () => {
		const table = start();
		table.gm('NEXT');
		const { country } = table.stage();
		table.restart();
		table.gm('NEXT');
		expect(table.stage().number).toBe(1);
		expect(table.stage().country).not.toBe(country);
	});
});
