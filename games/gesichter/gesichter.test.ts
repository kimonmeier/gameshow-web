import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = (options: Parameters<typeof playtest>[1] = {}) => {
	const table = playtest(game, options);
	table.gm('NEXT');
	table.advance(1_000);
	return table;
};

describe('Gesichter', () => {
	it('deckt Feld um Feld auf, jedes unter eigener Zufallsadresse', () => {
		const table = start();
		table.advance(9_000);
		const { tiles } = table.stage();
		expect(tiles).toHaveLength(4);
		expect(new Set(tiles.map((tile: any) => tile.url)).size).toBe(4);
		expect(tiles.every((tile: any) => /^\/geheim\/[0-9a-f]{32}$/.test(tile.url))).toBe(true);
	});

	it('verrät den Namen nur dem Gamemaster', () => {
		const table = start();
		expect(table.leaked('stage', 'players')).not.toMatch(/Clown|beispiele/);
		expect(table.master().name).toBe('Clown');
	});

	it('deckt nach dem Urteil den Rest schnell auf, für alle gleich', () => {
		const table = start();
		table.buzz(table.a);
		table.advance(5_000);
		expect(table.stage().tiles).toHaveLength(1);
		table.gm('JUDGE', true);
		table.advance(500);
		const { tiles } = table.stage();
		expect(tiles.length).toBeGreaterThan(3);
		expect(tiles.length).toBeLessThan(16);
		expect(table.player(table.a).tiles).toEqual(tiles);
		expect(table.player(table.b).tiles).toEqual(tiles);
		expect(table.stage()).toMatchObject({ step: 'rush', right: null, name: null });
		expect(table.points()).toEqual([0, 0]);
		table.advance(3_000);
		expect(table.stage()).toMatchObject({ step: 'solved', right: true, name: 'Clown' });
		expect(table.points()).toEqual([1, 0]);
	});

	it('gibt bei «Falsch» dem anderen Team den Punkt', () => {
		const table = start({ size: 2 });
		table.buzz(table.c);
		table.gm('JUDGE', false);
		table.advance(3_000);
		expect(table.points()).toEqual([0, 1]);
	});

	it('gibt auf Wunsch bei «Falsch» niemandem einen Punkt', () => {
		const table = start({ settings: { wrongGivesPoint: false } });
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.advance(3_000);
		expect(table.points()).toEqual([0, 0]);
		expect(table.stage().step).toBe('solved');
	});

	it('endet bei fünf Punkten', () => {
		const table = start();
		for (let i = 0; i < 5; i++) {
			table.buzz(table.b);
			table.gm('JUDGE', true);
			table.advance(3_000);
			table.gm('NEXT');
		}
		expect(table.over()).toEqual({ winner: table.cyan });
	});
});
