import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { DECK, findSets, isSet, sameCard, type Card } from './cards';
import game, { refill } from './server';

type Table = ReturnType<typeof playtest>;

const start = (options: Parameters<typeof playtest>[1] = {}) => {
	const table = playtest(game, options);
	table.gm('NEXT');
	table.advance(2_000);
	return table;
};
const pick = (table: Table, places: number[]) => places.forEach((at) => table.gm('PICK', at));
/** Drei Plätze, die kein Set ergeben. */
function wrongPlaces(table: Table): number[] {
	const cards: Card[] = table.stage().cards;
	const third = cards.findIndex((card, at) => at > 1 && !isSet([cards[0], cards[1], card]));
	return [0, 1, third];
}
/** Buzzert, nennt drei Karten und wartet die Auflösung ab. */
function answer(table: Table, player: string, right = true) {
	table.buzz(player as typeof table.a);
	pick(table, right ? table.master().sets[0] : wrongPlaces(table));
	table.gm('CHECK');
	table.advance(5_000);
}

describe('Set', () => {
	it('kennt 81 verschiedene Karten und genau 1080 Sets', () => {
		expect(DECK).toHaveLength(81);
		expect(new Set(DECK.map((card) => JSON.stringify(card))).size).toBe(81);
		expect(findSets(DECK)).toHaveLength(1080);
	});

	it('erkennt zwei gleiche und eine andere als Fehler', () => {
		const card = { shape: 0, color: 0, fill: 0, count: 0 };
		expect(isSet([card, { ...card, count: 1 }, { ...card, count: 2 }])).toBe(true);
		expect(isSet([card, { ...card, count: 1 }, { ...card, count: 1, color: 1 }])).toBe(false);
	});

	it('legt immer zwölf verschiedene Karten mit mindestens einem Set', () => {
		let board = refill([], [...Array(12).keys()]);
		for (let i = 0; i < 200; i++) {
			const places = findSets(board)[0];
			const next = refill(board, places);
			expect(findSets(next).length).toBeGreaterThan(0);
			expect(next.every((card, at) => next.findIndex((c) => sameCard(c, card)) === at)).toBe(true);
			// Neu sind nur die drei Plätze, und keine alte Karte kommt sofort zurück.
			next.forEach((card, at) => {
				if (places.includes(at)) expect(board.some((old) => sameCard(old, card))).toBe(false);
				else expect(card).toEqual(board[at]);
			});
			board = next;
		}
	});

	it('gibt den Buzzer erst frei, wenn alle Karten liegen', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.advance(400);
		const laid = table.stage().cards.filter(Boolean).length;
		expect(laid).toBeGreaterThan(1);
		expect(laid).toBeLessThan(12);
		table.buzz(table.a);
		expect(table.stage().answering).toBeNull();
		table.advance(2_000);
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({ step: 'buzzed', answering: table.a });
	});

	it('zeigt die Sets nur dem Gamemaster', () => {
		const table = start();
		expect(table.master().sets.length).toBeGreaterThan(0);
		expect(table.stage().sets).toBeNull();
		for (const id of table.ids) expect(table.player(id).sets).toBeNull();
	});

	it('löst eine Eigenschaft nach der anderen auf und gibt dann den Punkt', () => {
		const table = start();
		table.buzz(table.a);
		pick(table, table.master().sets[0]);
		table.advance(60_000);
		expect(table.stage()).toMatchObject({ step: 'buzzed', matches: [] });
		table.gm('CHECK');
		table.advance(1_100);
		expect(table.stage()).toMatchObject({ step: 'check', right: null });
		expect(table.stage().matches).toHaveLength(2);
		expect(table.points()).toEqual([0, 0]);
		table.advance(3_000);
		expect(table.stage()).toMatchObject({ step: 'solved', right: true, winner: table.violett });
		expect(table.stage().matches).not.toContain('mixed');
		expect(table.sounds.at(-1)).toBe('right');
		expect(table.points()).toEqual([1, 0]);
	});

	it('ersetzt danach genau die drei Karten', () => {
		const table = start();
		const before = table.stage().cards;
		answer(table, table.b);
		const { picked } = table.stage();
		table.gm('NEXT');
		expect(table.stage().cards.flatMap((c: any, at: number) => (c ? [] : [at]))).toEqual(picked);
		table.advance(2_000);
		const { cards, step } = table.stage();
		expect(step).toBe('open');
		cards.forEach((card: Card, at: number) =>
			expect(sameCard(card, before[at])).toBe(!picked.includes(at)),
		);
	});

	it('gibt bei einem falschen Set der Gegenseite den Punkt und lässt weitersuchen', () => {
		const table = start({ size: 2 });
		const { cards } = table.stage();
		answer(table, table.c, false);
		expect(table.stage()).toMatchObject({ right: false, winner: table.cyan });
		expect(table.stage().matches).toContain('mixed');
		expect(table.points()).toEqual([0, 1]);
		table.gm('NEXT');
		expect(table.stage()).toMatchObject({ step: 'open', cards, picked: [], matches: [] });
		answer(table, table.a);
		expect(table.points()).toEqual([1, 1]);
	});

	it('wertet «Keine Antwort» als falsch, auf Wunsch ohne Punkt', () => {
		for (const [wrongGivesPoint, points] of [
			[true, [0, 1]],
			[false, [0, 0]],
		] as const) {
			const table = start({ settings: { wrongGivesPoint } });
			table.buzz(table.a);
			table.gm('PICK', 3);
			table.gm('NO_ANSWER');
			expect(table.stage()).toMatchObject({ step: 'solved', right: false, picked: [] });
			expect(table.points()).toEqual(points);
		}
	});

	it('wählt Karten auch wieder ab und nimmt höchstens drei', () => {
		const table = start();
		table.gm('PICK', 0);
		expect(table.stage().picked).toEqual([]);
		table.buzz(table.a);
		pick(table, [0, 1]);
		table.gm('CHECK');
		expect(table.stage().step).toBe('buzzed');
		pick(table, [1, 5, 6, 7]);
		expect(table.stage().picked).toEqual([0, 5, 6]);
	});

	it('verrät mit einem Tipp höchstens zwei Karten eines Sets', () => {
		const table = start();
		const [set] = table.master().sets;
		for (const count of [1, 2, 2]) {
			table.gm('HINT');
			expect(table.stage().hints).toEqual(set.slice(0, count));
		}
		answer(table, table.a);
		table.gm('NEXT');
		expect(table.stage().hints).toEqual([]);
	});

	it('zeigt ohne Punkt ein Set, wenn niemand eines findet', () => {
		const table = start();
		const [set] = table.master().sets;
		table.gm('SKIP');
		expect(table.stage()).toMatchObject({ step: 'solved', picked: set, right: null });
		expect(table.points()).toEqual([0, 0]);
		table.buzz(table.a);
		expect(table.stage().answering).toBeNull();
		table.gm('NEXT');
		table.advance(2_000);
		expect(table.stage().step).toBe('open');
	});

	it('endet bei sechs Punkten', () => {
		const table = start();
		for (let i = 0; i < 6; i++) {
			answer(table, table.b);
			table.gm('NEXT');
			table.advance(2_000);
		}
		expect(table.over()).toEqual({ winner: table.cyan });
	});

	it('geht nach einem Neustart weiter, ein gewertetes Set zählt nicht zweimal', () => {
		const table = start();
		const before = table.stage().cards;
		answer(table, table.a);
		const { picked } = table.stage();
		table.restart();
		table.gm('NEXT');
		table.advance(3_000);
		table.stage().cards.forEach((card: Card, at: number) =>
			expect(sameCard(card, before[at])).toBe(!picked.includes(at)),
		);
		expect(table.points()).toEqual([1, 0]);
	});

	it('lehnt in den Experten-Optionen doppelte Karten ab', () => {
		const table = start();
		const board = structuredClone(table.values().game.board);
		board[1] = board[0];
		expect(() => table.set('game', { board })).toThrow(/nur einmal/);
	});
});
