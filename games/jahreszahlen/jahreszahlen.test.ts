import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = (settings = {}) => {
	const table = playtest(game, { settings });
	table.gm('NEXT');
	return table;
};
const shown = (table: ReturnType<typeof start>) =>
	table.stage().hints.filter((hint: string | null) => hint !== null).length;

describe('Jahreszahlen', () => {
	it('gibt alle zehn Sekunden einen Hinweis, künftige bleiben auf dem Server', () => {
		const table = start();
		expect(shown(table)).toBe(1);
		table.advance(10_000);
		expect(shown(table)).toBe(2);
		table.gm('HINT');
		expect(shown(table)).toBe(3);
		table.advance(200_000);
		expect(shown(table)).toBe(5);
		expect(table.stage()).toMatchObject({ step: 'open', year: null });
	});

	it('geht nach einer falschen Antwort weiter, bis jemand richtig liegt', () => {
		const table = start();
		table.buzz(table.a);
		table.advance(60_000);
		expect(shown(table)).toBe(1);
		table.gm('JUDGE', false);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
		table.gm('RESUME');
		table.advance(10_000);
		expect(shown(table)).toBe(2);
		table.buzz(table.a);
		table.gm('JUDGE', true);
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 1]);
		expect(table.stage().canResume).toBe(false);
	});

	it('zeigt restliche Hinweise und Jahr getrennt', () => {
		const table = start();
		table.gm('CLOSE');
		expect(table.master().parts).toEqual(['Restliche Hinweise', 'Jahr']);
		table.gm('SHOW', 1);
		expect(shown(table)).toBe(1);
		expect(table.stage().year).toBe(table.master().year);
		table.gm('SHOW', 0);
		expect(shown(table)).toBe(5);
		expect(table.stage().step).toBe('solved');
	});
});
