import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = () => {
	const table = playtest(game, {
		settings: { questions: [{ question: 'Seit wann fahren die SBB?', year: 1902 }] },
	});
	table.gm('NEXT');
	return table;
};

describe('Toleranzjahre', () => {
	it('verrät vom Tipp nur, dass es ihn gibt', () => {
		const table = start();
		table.send(table.a, 'TIP', '1904');
		table.send(table.a, 'NOTE', 'sicher vor 1910');
		expect(table.player(table.a)).toMatchObject({ mine: '1904' });
		expect(table.stage()).toMatchObject({ given: [table.violett], tips: [], mine: '', notes: {} });
		expect(JSON.stringify(table.player(table.b))).not.toMatch(/1904|1910/);
	});

	it('lässt erst buzzern, wenn der Gamemaster die Toleranz startet', () => {
		const table = start();
		table.send(table.a, 'TIP', '1904');
		table.advance(40_000);
		expect(table.stage()).toMatchObject({ phase: 'ready', tolerance: 0 });
		table.send(table.a, 'TIP', '1902');
		table.buzz(table.a);
		expect(table.stage().step).toBe('open');
		table.gm('START');
		table.advance(4_000);
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({ tolerance: 2, step: 'judged', right: null });
		expect(table.master().right).toBe(true);
		table.advance(20_000);
		expect(table.stage().tolerance).toBe(2);
		for (const part of [0, 2, 1]) table.gm('SHOW', part);
		expect(table.stage()).toMatchObject({ year: 1902, tips: [{ year: 1904 }], step: 'judged' });
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 0]);
	});

	it('gibt den Punkt der Gegenseite, wenn der Tipp zu weit weg liegt oder fehlt', () => {
		for (const tip of ['1904', '']) {
			const table = start();
			table.send(table.b, 'TIP', tip);
			table.gm('START');
			table.advance(2_000);
			table.buzz(table.b);
			table.gm('RESULT');
			expect(table.points()).toEqual([1, 0]);
		}
	});

	it('hört nach der grössten Toleranz auf', () => {
		const table = start();
		table.gm('START');
		table.advance(11_900);
		expect(table.stage()).toMatchObject({ step: 'open', tolerance: 5 });
		table.advance(200);
		expect(table.stage().step).toBe('closed');
	});
});
