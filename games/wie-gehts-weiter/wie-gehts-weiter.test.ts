import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { hits } from './bets';
import game from './server';

const song = (title: string) => ({
	title,
	text: ['Eins', 'zwei', 'drei', ...Array.from({ length: 18 }, (_, at) => `w${at + 1}.`)].join(' '),
});
const start = (rounds = 2) => {
	const table = playtest(game, { size: 2, settings: { rounds, songs: [song('A'), song('B')] } });
	table.gm('NEXT');
	return table;
};

describe('Wie geht’s weiter?', () => {
	it('kennt die Grenzen der Wettstufen', () => {
		expect([5, 6, 10, 11, 16].map((said) => [0, 1, 2].filter((bet) => hits(bet, said)))).toEqual([
			[0],
			[1],
			[1],
			[2],
			[2],
		]);
	});

	it('zeigt drei Wörter und lässt nur die Gegenseite verdeckt wetten', () => {
		const table = start();
		expect(table.stage()).toMatchObject({ given: 'Eins zwei drei', said: 0 });
		expect(table.leaked('stage', 'players')).not.toMatch(/w1\./);
		table.send(table.a, 'BET', 0);
		expect(table.stage().placed).toBe(false);
		table.send(table.b, 'BET', 0);
		table.send(table.d, 'BET', 1);
		expect(table.player(table.b).bet).toBe(1);
		expect(table.master().bet).toBe(1);
		for (const view of [table.stage(), table.player(table.a)])
			expect(view).toMatchObject({ bet: null, placed: true });
	});

	it('verteilt Punkte für Wörter und Wette einzeln, in freier Reihenfolge', () => {
		const table = start();
		table.send(table.b, 'BET', 1);
		table.gm('START');
		table.send(table.b, 'BET', 0);
		table.gm('SAID', 7);
		expect(table.stage().words.slice(6, 8)).toEqual(['w7.', null]);
		table.gm('END');
		expect(table.stage()).toMatchObject({ step: 'done', mistake: 7 });
		table.gm('NEXT');
		expect(table.stage().number).toBe(1);
		table.gm('SHOWBET');
		expect(table.points()).toEqual([0, 4]);
		table.gm('SAID', 2);
		expect(table.stage().said).toBe(7);
		table.gm('COUNT');
		table.gm('COUNT');
		expect(table.points()).toEqual([7, 4]);
		table.gm('TEXT');
		expect(table.stage().words[15]).toBe('w16.');
		table.gm('NEXT');
		expect(table.stage()).toMatchObject({ number: 2, reciters: table.cyan, bet: null });
	});

	it('geht ohne Wette weiter und endet nach der letzten Runde', () => {
		const table = start(1);
		table.gm('START');
		table.gm('SAID', 16);
		table.gm('END');
		table.gm('COUNT');
		expect(table.stage().mistake).toBeNull();
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: table.violett });
	});
});
