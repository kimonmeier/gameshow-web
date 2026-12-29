import { playtest } from 'gameshow-server/testing';
import { expect, it } from 'vitest';
import game from './server';

it.each([1, 2] as const)('läuft mit %i pro Team und verrät die Antwort nicht', (size) => {
	const table = playtest(game, { size, settings: { toWin: 1 } });
	table.gm('NEXT');
	expect(table.leaked('stage', 'players')).not.toContain('Bern"');
	table.buzz(table.b);
	table.gm('JUDGE', true);
	expect(table.points()).toEqual([0, 1]);
	expect(table.over()).toEqual({ winner: table.cyan });
});
