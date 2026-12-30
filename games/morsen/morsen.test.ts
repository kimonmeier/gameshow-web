import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { CODE, beeps, encode } from './morse';
import game from './server';

const start = () => {
	const table = playtest(game, { settings: { words: [{ word: 'Tee' }, { word: 'Rose' }] } });
	table.gm('NEXT');
	return table;
};

describe('Morsen', () => {
	it('kennt alle Buchstaben, jeden mit eigenem Zeichen', () => {
		expect(Object.keys(CODE).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
		expect(new Set(Object.values(CODE)).size).toBe(26);
		expect(encode('sos')).toEqual(['...', '---', '...']);
	});

	it('piept Striche dreimal so lang und lässt zwischen Buchstaben Luft', () => {
		expect(beeps(['.-', '.'], 1)).toEqual([
			{ at: 0, length: 1, letter: 0 },
			{ at: 2, length: 3, letter: 0 },
			{ at: 11, length: 1, letter: 1 },
		]);
	});

	it('verschickt nur den Ton, nie das Wort', () => {
		const table = start();
		expect(table.stage()).toMatchObject({ signal: { id: 1 }, word: null, codes: null });
		expect(JSON.stringify(table.player(table.a))).not.toMatch(/tee/i);
		table.gm('REPLAY');
		expect(table.stage().signal.id).toBe(2);
	});

	it('verstummt beim Buzz und löst Zeichen und Wort getrennt auf', () => {
		const table = start();
		table.buzz(table.b);
		expect(table.stage().signal).toBeNull();
		table.gm('REPLAY');
		expect(table.stage().signal).toBeNull();
		table.gm('JUDGE', true);
		table.gm('SHOW', 0);
		expect(table.stage()).toMatchObject({ codes: ['-', '.', '.'], word: null });
		table.gm('REPLAY');
		expect(table.stage().signal).not.toBeNull();
		table.gm('SHOW', 1);
		table.gm('RESULT');
		expect(table.stage()).toMatchObject({ word: 'TEE', step: 'solved' });
		expect(table.points()).toEqual([0, 1]);
	});

	it('nimmt nur Wörter, die sich morsen lassen', () => {
		expect(game.check({ words: [{ word: 'Käse' }, { word: 'Rad' }] } as any)).toHaveLength(1);
	});
});
