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

	it('zeigt den Schnelldurchlauf zuerst nur Bühne und Gamemaster', () => {
		const table = start();
		table.buzz(table.a);
		table.advance(2_000);
		expect(table.stage().tiles).toHaveLength(16);
		expect(table.master().tiles).toHaveLength(16);
		expect(table.player(table.a).tiles).toHaveLength(1);
		table.gm('JUDGE', true);
		expect(table.player(table.a).tiles).toHaveLength(16);
	});

	it('gibt bei «Ablehnen» dem anderen Team den Punkt', () => {
		const table = start({ size: 2 });
		table.buzz(table.c);
		table.gm('JUDGE', false);
		expect(table.points()).toEqual([0, 1]);
	});

	it('gibt auf Wunsch bei «Ablehnen» niemandem einen Punkt', () => {
		const table = start({ settings: { wrongGivesPoint: false } });
		table.buzz(table.a);
		table.gm('JUDGE', false);
		expect(table.points()).toEqual([0, 0]);
		expect(table.stage().solved).toBe(true);
	});

	it('endet bei fünf Punkten', () => {
		const table = start();
		for (let i = 0; i < 5; i++) {
			table.buzz(table.b);
			table.gm('JUDGE', true);
			table.gm('NEXT');
		}
		expect(table.over()).toEqual({ winner: table.cyan });
	});
});
