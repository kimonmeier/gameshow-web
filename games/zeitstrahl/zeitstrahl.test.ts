import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const events = [1900, 1950, 1925, 1975, 1950, 1800, 1850, 1825, 1700, 1750, 1725, 1730].map(
	(year, i) => ({ title: `Ereignis ${'ABCDEFGHIJKL'[i]}`, year }),
);
const start = (size: 1 | 2 = 1, extra = {}) => {
	const table = playtest(game, { size, settings: { events, ...extra } });
	table.gm('NEXT');
	return table;
};

describe('Zeitstrahl', () => {
	it('lässt eine richtige Karte liegen und gibt weiter', () => {
		const table = start();
		expect(table.stage().row.map((event: any) => event.year)).toEqual([1900, 1950]);
		table.send(table.a, 'PLACE', 1);
		expect(table.stage().placed).toMatchObject({ correct: true });
		table.gm('NEXT');
		expect(table.stage().row.map((event: any) => event.year)).toEqual([1900, 1925, 1950]);
		expect(table.turn()).toBe(table.b);
		expect(table.points()).toEqual([0, 0]);
	});

	it('gibt bei einem Fehler den anderen den Punkt und beginnt neu', () => {
		const table = start();
		table.send(table.a, 'PLACE', 0);
		expect(table.points()).toEqual([0, 1]);
		table.gm('NEXT');
		expect(table.stage().row).toHaveLength(2);
		expect(table.turn()).toBe(table.b);
	});

	it('nimmt bei gleichen Jahren beide Seiten', () => {
		for (const gap of [2, 3]) {
			const table = playtest(game, {
				settings: {
					events: [
						{ title: 'A', year: 1900 },
						{ title: 'B', year: 1950 },
						{ title: 'C', year: 1960 },
						{ title: 'D', year: 1950 },
					],
					startCards: 3,
				},
			});
			table.gm('NEXT');
			table.send(table.a, 'PLACE', gap - 1);
			expect(table.stage().placed.correct).toBe(true);
		}
	});

	it('zählt abgelaufene Zeit als Fehler', () => {
		const table = start();
		table.advance(20_000);
		expect(table.points()).toEqual([0, 1]);
	});

	it('verrät die Jahreszahl erst nach dem Ablegen', () => {
		const table = start();
		expect(table.stage().card.year).toBeNull();
		expect(table.leaked('stage', 'players')).not.toContain('1925');
		expect(table.master().card.year).toBe(1925);
		table.send(table.a, 'PLACE', 1);
		expect(table.stage().card.year).toBe(1925);
	});

	it('lässt nur die Person am Zug legen, im Team reihum', () => {
		const table = start(2);
		table.send(table.c, 'PLACE', 1);
		table.send(table.b, 'PLACE', 1);
		expect(table.stage().placed).toBeNull();
		const order = [table.turn()];
		for (let i = 0; i < 4; i++) {
			table.send(table.turn()!, 'PLACE', 0);
			table.gm('NEXT');
			order.push(table.turn());
		}
		expect(order.slice(0, 4)).toEqual([table.a, table.b, table.c, table.d]);
	});

	it('zeigt der Bühne, über welcher Lücke jemand schwebt', () => {
		const table = start();
		table.send(table.a, 'HOVER', 2);
		expect(table.stage().hover).toBe(2);
		table.send(table.b, 'HOVER', 0);
		expect(table.stage().hover).toBe(2);
	});

	it('gewinnt, wer zuerst drei Punkte hat', () => {
		const table = start(1, { toWin: 1 });
		table.send(table.a, 'PLACE', 0);
		expect(table.over()).toEqual({ winner: table.cyan });
	});

	it('behält Reihe und Zug über einen Neustart', () => {
		const table = start();
		table.send(table.a, 'PLACE', 1);
		table.restart();
		table.gm('NEXT');
		expect(table.stage().row).toHaveLength(3);
		expect(table.turn()).toBe(table.b);
	});
});
