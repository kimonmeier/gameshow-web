import type { ServerGame } from 'gameshow-sdk';
import { int, orNone, player, value } from 'gameshow-sdk/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { playtest } from '../testing';

const game: ServerGame = {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'toWin', label: 'Punkte', type: 'number', default: 3, min: 1, max: 9 },
		{
			key: 'words',
			label: 'Wörter',
			type: 'list',
			fields: [{ key: 'w', label: 'Wort', type: 'text' }],
			default: [{ w: 'a' }, { w: 'b' }],
		},
	],
	messages: { NEXT: { from: 'gamemaster', schema: z.undefined() } },
	create(ctx, settings) {
		let number = 0;
		let who: any = null;
		return {
			onMessage: () => {
				ctx.draw('words');
				ctx.round.open();
				ctx.clock.countdown(10_000, () => (number += 1));
			},
			view: () => {
				if (number === 13) throw new Error('Unglück');
				return { number, who, toWin: settings.toWin };
			},
			values: () => ({
				number: value(
					'Nummer',
					int(0, 20),
					() => number,
					(next) => (number = next),
				),
				who: value(
					'Wer',
					orNone(player),
					() => who,
					(next) => (who = next),
				),
			}),
		};
	},
};
const start = () => playtest(game);

describe('Experten-Optionen', () => {
	it('ändern Werte der Show, der Teams und des Spiels', () => {
		const table = start();
		table.set('show', { gameNumber: 5 });
		table.set('team-violett', { gamePoints: 2, name: 'Füchse' });
		table.set('game', { number: 7, who: table.b });
		table.set('settings', { toWin: 8 });
		expect(table.full('stage')).toMatchObject({
			gameNumber: 5,
			teams: [{ gamePoints: 2, name: 'Füchse' }, {}],
			game: { view: { number: 7, who: table.b, toWin: 8 } },
		});
	});

	it.each([
		['show', { targetPoints: 0 }, /mindestens 1/],
		['show', { targetPoints: 'viel' }, /Zahl/],
		['game', { number: 1.5 }, /ganze Zahl/],
		['game', { who: 'niemand' }, /spielt gerade nicht mit/],
		['show', { phase: 'pause' }, /läuft ein Spiel/],
		['show', { fairplay: 'strict' }, /nicht zugestimmt/],
		['show', { joinCode: 'ab' }, /Form/],
		['round', { buzzerState: 'taken' }, /gehört eine Person/],
		['gamemaster', { link: 'https://example.com/' }, /vdo\.ninja/],
		['team-cyan', { color: 'url(x)' }, /Form/],
	])('lehnen in %s %j ab', (group, changes, reason) => {
		const table = start();
		const before = JSON.stringify(table.values());
		expect(() => table.set(group, changes)).toThrow(reason);
		expect(JSON.stringify(table.values())).toBe(before);
	});

	it('nehmen alles zurück, wenn das Spiel mit einem Wert nicht zurechtkommt', () => {
		const table = start();
		expect(() => table.set('game', { who: table.a, number: 13 })).toThrow(/Unglück/);
		expect(table.values().game).toMatchObject({ number: 0, who: null });
		expect(table.fault()).toBeNull();
		expect(table.show.expert.canUndo).toBeNull();
	});

	it('überschreiben nichts, was sich inzwischen geändert hat', () => {
		const table = start();
		const change = { group: 'game', key: 'number', before: 0, value: 4 };
		table.set('game', { number: 2 });
		expect(() => table.show.expert.change([change])).toThrow(/inzwischen geändert/);
		expect(table.values().game.number).toBe(2);
	});

	it('kennen keine fremden Schlüssel', () => {
		const { expert } = start().show;
		for (const key of ['constructor', '__proto__', 'token']) {
			expect(() => expert.change([{ group: 'game', key, before: null, value: 1 }])).toThrow();
		}
	});

	it('nehmen die letzte Änderung zurück', () => {
		const table = start();
		table.set('game', { number: 2 });
		table.set('team-cyan', { showPoints: 6 });
		table.show.expert.undo();
		expect(table.full('stage').teams[1].showPoints).toBe(0);
		table.show.expert.undo();
		expect(table.values().game.number).toBe(0);
		expect(() => table.show.expert.undo()).toThrow();
	});

	it('stellen die Uhr um, laufend und angehalten', () => {
		const table = start();
		table.gm('NEXT');
		table.set('game', { countdown: 30 });
		expect(table.full('stage').countdown).toEqual({ remainingMs: 30_000, totalMs: 30_000 });
		table.advance(29_999);
		expect(table.stage().number).toBe(0);
		table.advance(1);
		expect(table.stage().number).toBe(1);
	});

	it('geben gespielte Einträge wieder frei', () => {
		const table = start();
		table.gm('NEXT');
		expect(table.values().settings['used-words']).toEqual([true, false]);
		table.set('settings', { 'used-words': [false, true] });
		expect(table.values().settings['used-words']).toEqual([false, true]);
	});

	it('setzen ein entschiedenes Spiel fort', () => {
		const table = start();
		table.show.desk({ do: 'endGame' });
		expect(table.over()).toEqual({ winner: null });
		table.set('run', { over: null });
		expect(table.over()).toBeNull();
	});

	it('zeigen weder Platzschlüssel noch erreichen sie die Spieler', () => {
		const table = start();
		const token = (table.show.save() as any).people[0].token;
		expect(JSON.stringify(table.values())).not.toContain(token);
		expect(JSON.stringify(table.full('player', table.a))).not.toContain('"values"');
	});
});
