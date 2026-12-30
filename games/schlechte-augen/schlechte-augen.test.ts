import { existsSync } from 'node:fs';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { LAST, LEVELS } from './levels';
import game from './server';
import images from './server/images.json';
import practice from './server/practice.json';

const start = () => {
	const table = playtest(game);
	table.gm('NEXT');
	return table;
};

describe('Schlechte Augen', () => {
	it('hat zu jedem Bild alle Stufen', () => {
		for (const { image } of [...images, ...practice]) {
			expect(image).toHaveLength(LEVELS.length);
			for (const file of image) expect(existsSync(`${import.meta.dirname}/${file}`)).toBe(true);
		}
	});

	it('schickt immer nur die aktuelle Stufe, jede unter neuer Adresse', () => {
		const table = start();
		const first = table.stage().url;
		expect(table.stage().level).toBe(0);
		table.advance(table.stage().stepMs);
		expect(table.stage().level).toBe(1);
		expect(table.stage().url).not.toBe(first);
		expect(JSON.stringify(table.stage())).not.toMatch(/bilder/);
		table.advance(60_000);
		// Ganz scharf wird es erst bei der Auflösung.
		expect(table.stage()).toMatchObject({ level: LAST, sharp: false, step: 'open' });
	});

	it('bleibt beim Buzz stehen und zeigt Bild und Antwort getrennt', () => {
		const table = start();
		table.advance(6_000);
		const { level } = table.stage();
		table.buzz(table.a);
		table.advance(30_000);
		expect(table.stage().level).toBe(level);
		table.gm('JUDGE', true);
		table.gm('SHOW', 1);
		expect(table.stage()).toMatchObject({ answer: table.master().answer, sharp: false });
		table.gm('SHOW', 0);
		table.gm('RESULT');
		expect(table.stage()).toMatchObject({ sharp: true, step: 'solved' });
		expect(table.points()).toEqual([1, 0]);
	});
});
