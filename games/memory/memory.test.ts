import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

type Table = ReturnType<typeof playtest>;

/** Liest das Motiv jeder Karte aus dem gesicherten Stand, den nur der Server hat. */
const motifs = (table: Table): number[] =>
	(table.show.save() as any).run.saved.cards.map((card: any) => card.motif);

function pairs(table: Table): [number, number][] {
	const all = motifs(table);
	return [...new Set(all)].map((motif) => [all.indexOf(motif), all.lastIndexOf(motif)]);
}
/** Anna findet alle Paare. */
const clear = (table: Table) =>
	pairs(table).forEach((pair) => {
		pair.forEach((at) => table.send(table.a, 'FLIP', at));
		table.gm('CHECK');
	});
const start = (options = {}) => playtest(game, { settings: { grid: '4x3' }, ...options });

describe('Memory', () => {
	it('legt jedes Motiv genau zweimal aus', () => {
		const counts = new Map<number, number>();
		motifs(start()).forEach((motif) => counts.set(motif, (counts.get(motif) ?? 0) + 1));
		expect([...counts.values()]).toEqual(Array(6).fill(2));
	});

	it('gibt für ein Paar einen Punkt und den nächsten Zug', () => {
		const table = start();
		const [[x, y]] = pairs(table);
		table.send(table.a, 'FLIP', x);
		table.send(table.a, 'FLIP', y);
		table.advance(30_000);
		expect(table.points()).toEqual([0, 0]);
		table.gm('CHECK');
		expect(table.points()).toEqual([1, 0]);
		expect(table.turn()).toBe(table.a);
	});

	it('gibt bei zwei verschiedenen Karten weiter und dreht sie zurück', () => {
		const table = start();
		const [[x], [y]] = pairs(table);
		table.send(table.a, 'FLIP', x);
		table.send(table.a, 'FLIP', y);
		expect(table.stage().cards.filter((card: any) => card.face)).toHaveLength(2);
		table.advance(30_000);
		expect(table.stage().cards.filter((card: any) => card.face)).toHaveLength(2);
		table.gm('CHECK');
		expect(table.sounds.at(-1)).toBe('wrong');
		// Ein zweiter Druck ändert nichts mehr.
		table.gm('CHECK');
		table.advance(1_000);
		expect(table.stage().cards.filter((card: any) => card.face)).toHaveLength(0);
		expect(table.turn()).toBe(table.b);
	});

	it('nimmt nur Karten von der Person am Zug und höchstens zwei', () => {
		const table = start();
		table.send(table.b, 'FLIP', 0);
		expect(table.stage().cards[0].open).toBe(false);
		const [[x], [y], [z]] = pairs(table);
		[x, x, y, z].forEach((at) => table.send(table.a, 'FLIP', at));
		expect(table.stage().cards.filter((card: any) => card.open)).toHaveLength(2);
	});

	it('wechselt im Team reihum ab', () => {
		const table = start({ size: 2 });
		const order = [table.turn()];
		for (let i = 0; i < 4; i++) {
			const [[x], [y]] = pairs(table);
			table.send(table.turn()!, 'FLIP', x);
			table.send(table.turn()!, 'FLIP', y);
			table.gm('CHECK');
			table.advance(1_000);
			order.push(table.turn());
		}
		expect(order).toEqual([table.a, table.b, table.c, table.d, table.a]);
	});

	it('lässt den Partner weiterspielen, wenn jemand ausfällt', () => {
		const table = start({ size: 2 });
		table.drop(table.a);
		expect(table.turn()).toBe(table.c);
		table.rejoin(table.a);
		expect(table.turn()).toBe(table.a);
	});

	it('verrät verdeckte Karten niemandem', () => {
		const table = start();
		expect(table.leaked('stage', 'players')).not.toMatch(/icon|url/);
		expect(JSON.stringify(table.master())).not.toMatch(/icon|url/);
	});

	it('endet, wenn das Feld leer ist, und kennt den Sieger', () => {
		const table = start();
		clear(table);
		expect(table.over()).toEqual({ winner: table.violett });
		expect(table.points()).toEqual([6, 0]);
	});

	it('teilt bei mehreren Runden neu aus, das andere Team beginnt', () => {
		const table = start({ settings: { grid: '4x3', rounds: 2 } });
		clear(table);
		expect(table.over()).toBeNull();
		table.gm('NEXT_ROUND');
		expect(table.stage().cards.every((card: any) => !card.face)).toBe(true);
		expect(table.turn()).toBe(table.b);
	});

	it('geht nach einem Neustart des Servers mit demselben Feld weiter', () => {
		const table = start();
		const [[x, y]] = pairs(table);
		table.send(table.a, 'FLIP', x);
		table.send(table.a, 'FLIP', y);
		table.gm('CHECK');
		const before = motifs(table);
		table.restart();
		expect(motifs(table)).toEqual(before);
		expect(table.points()).toEqual([1, 0]);
		expect(table.stage().cards[x].owner).toBe(table.violett);
	});
});
