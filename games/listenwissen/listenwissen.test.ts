import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { parse } from './entries';
import game from './server';

const start = (size: 1 | 2 = 1) => {
	const table = playtest(game, {
		size,
		settings: {
			toWin: 1,
			lists: [
				{ topic: 'Himmel', entries: 'Norden\nOsten (rechts)\nSüden' },
				{ topic: 'Jahr', entries: 'Winter\nSommer' },
			],
		},
	});
	table.gm('NEXT');
	table.gm('START');
	return table;
};
const turn = (table: ReturnType<typeof start>) => table.full('stage').turn;

describe('Listenwissen', () => {
	it('liest Einträge mit erlaubten Schreibweisen', () => {
		expect(parse('Niederlande (Holland)\n\n Polen ')).toEqual([
			{ name: 'Niederlande', also: 'Holland' },
			{ name: 'Polen', also: '' },
		]);
	});

	it('gibt nach jedem Treffer reihum weiter und verrät die offenen Einträge nicht', () => {
		const table = start(2);
		const order = [turn(table)];
		table.gm('TAKE', 1);
		order.push(turn(table));
		table.gm('TAKE', 1);
		table.gm('TAKE', 0);
		order.push(turn(table));
		expect(order).toEqual([table.a, table.b, table.c]);
		expect(table.stage().entries).toEqual(['Norden', 'Osten', null]);
		expect(JSON.stringify(table.stage())).not.toMatch(/Süden|rechts/);
		expect(table.master().also).toEqual(['', 'rechts', '']);
	});

	it('lässt den Gamemaster auch nach Ablauf der Zeit entscheiden', () => {
		const table = start();
		table.advance(16_000);
		expect(table.stage()).toMatchObject({ step: 'turn', late: true });
		table.gm('TAKE', 0);
		expect(table.stage()).toMatchObject({ step: 'turn', late: false });
		table.gm('FAIL');
		expect(table.stage()).toMatchObject({ step: 'failed', loser: table.b, result: false });
		expect(table.points()).toEqual([0, 0]);
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 0]);
		table.gm('TAKE', 2);
		expect(table.stage().entries).toEqual(['Norden', null, 'Süden']);
		table.gm('OPEN');
		expect(table.stage().entries[1]).toBe('Osten');
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('gibt keinen Punkt, wenn alles gefunden ist, und wechselt den Anfang', () => {
		const table = start();
		for (const at of [0, 1, 2]) table.gm('TAKE', at);
		expect(table.stage().step).toBe('complete');
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 0]);
		table.gm('NEXT');
		table.gm('START');
		expect(turn(table)).toBe(table.b);
	});
});
