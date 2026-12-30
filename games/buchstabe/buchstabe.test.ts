import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = () => {
	const table = playtest(game, { settings: { topics: [{ topic: 'Tiere', blocked: 'x, q' }] } });
	table.gm('NEXT');
	return table;
};

describe('Buchstabe für Buchstabe', () => {
	it('sperrt Buchstaben und zeigt das Thema, bevor die Uhr läuft', () => {
		const table = start();
		expect(table.stage()).toMatchObject({ step: 'topic', topic: 'Tiere', blocked: 'XQ' });
		table.gm('TAKE', 0);
		expect(table.stage().taken[0]).toBeNull();
		table.gm('START');
		table.gm('TAKE', 23);
		expect(table.full('stage').turn).toBe(table.a);
		table.gm('TAKE', 0);
		expect(table.stage().taken[0]).toBe(table.a);
		expect(table.full('stage').turn).toBe(table.b);
	});

	it('endet auch, wenn alle freien Buchstaben weg sind', () => {
		const table = start();
		table.gm('START');
		for (let at = 0; at < 26; at++) table.gm('TAKE', at);
		expect(table.stage()).toMatchObject({ step: 'complete', opened: [] });
	});

	it('gibt den Punkt der Gegenseite', () => {
		const table = start();
		table.gm('START');
		table.gm('FAIL');
		table.gm('OPEN');
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
		expect(table.stage().opened).toEqual([]);
	});
});
