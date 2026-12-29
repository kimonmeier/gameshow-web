import { readdirSync, readFileSync } from 'node:fs';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const secret = new URL('./secret/', import.meta.url);
const data = readFileSync(new URL('laender.json', secret), 'utf8');
const countries = JSON.parse(data) as {
	code: string;
	name: string;
	twins: string[];
}[];
const start = (options: Parameters<typeof playtest>[1] = {}) =>
	playtest(game, { files: { 'laender.json': data }, ...options });

describe('Flaggen', () => {
	it('hat zu jedem Land ein Bild', () => {
		const files = new Set(readdirSync(new URL('flaggen', secret)));
		for (const { code } of countries) {
			expect(files.has(`${code}.svg`)).toBe(true);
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
	it('zeigt genau eine Flagge und verrät das Land nur dem Gamemaster', () => {
		const table = start();
		table.gm('NEXT');
		expect(table.stage()).toMatchObject({ step: 'open', country: null, twins: [] });
		expect(table.stage().flag).toMatch(/^\/geheim\/[0-9a-f]{32}$/);
		expect(table.leaked('stage', 'players')).not.toContain(table.master().country);
	});

	it('löst erst nach dem Urteil des Gamemasters auf', () => {
		const table = start();
		table.gm('NEXT');
		table.buzz(table.b);
		table.advance(60_000);
		expect(table.stage()).toMatchObject({ step: 'buzzed', answering: table.b });
		table.gm('JUDGE', true);
		expect(table.stage()).toMatchObject({ step: 'rush', country: null, right: null });
		expect(table.points()).toEqual([0, 0]);
		table.advance(1_250);
		expect(table.stage()).toMatchObject({ step: 'solved', right: true, winner: table.cyan });
		expect(table.points()).toEqual([0, 1]);
	});

	it('gibt bei «Falsch» der Gegenseite den Punkt, auf Wunsch niemandem', () => {
		for (const wrongGivesPoint of [true, false]) {
			const table = start({ size: 2, settings: { wrongGivesPoint } });
			table.gm('NEXT');
			table.buzz(table.a);
			table.gm('JUDGE', false);
			table.advance(1_250);
			expect(table.points()).toEqual([0, wrongGivesPoint ? 1 : 0]);
		}
	});

	it('wartet nach Ablauf der Zeit auf den Gamemaster', () => {
		const table = start();
		table.gm('NEXT');
		table.advance(60_000);
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({ step: 'closed', country: null, answering: null });
		table.gm('SKIP');
		expect(table.stage()).toMatchObject({ step: 'solved', winner: null });
		expect(table.stage().country).toBeTruthy();
	});

	it('nennt dem Gamemaster Länder mit derselben Flagge', () => {
		const table = start();
		table.gm('NEXT');
		table.set('game', { country: 'mc' });
		expect(table.master().twins).toContain('Indonesien');
	});

	it('zeigt nie zweimal dasselbe Land und endet, wenn keines mehr da ist', () => {
		const table = start({ settings: { continent: 'OC' } });
		const seen = new Set<string>();
		const total = table.stage().left;
		for (let i = 0; i < total; i++) {
			table.gm('NEXT');
			table.gm('SKIP');
			seen.add(table.stage().country);
		}
		expect(seen.size).toBe(total);
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: null });
	});

	it('ist mit genug Punkten entschieden', () => {
		const table = start({ settings: { toWin: 1 } });
		table.gm('NEXT');
		table.buzz(table.a);
		table.gm('JUDGE', true);
		table.advance(1_250);
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('ersetzt nach einem Neustart die angefangene Frage', () => {
		const table = start();
		table.gm('NEXT');
		const { country } = table.master();
		table.restart();
		table.gm('NEXT');
		expect(table.stage().number).toBe(1);
		expect(table.master().country).not.toBe(country);
	});
});
