import { existsSync } from 'node:fs';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';
import names from './server/names.json';
import practice from './server/practice.json';

const start = () => {
	const table = playtest(game);
	table.gm('NEXT');
	return table;
};
const seen = (table: ReturnType<typeof start>) =>
	table.stage().people.filter(({ url }: { url: string | null }) => url).length;

describe('Namen', () => {
	it('hat zu jeder Person ein Bild', () => {
		for (const entry of [...names, ...practice]) {
			for (const [key, value] of Object.entries(entry)) {
				if (key.startsWith('image'))
					expect(existsSync(`${import.meta.dirname}/${value}`)).toBe(true);
			}
		}
	});

	it('zeigt ein Bild nach dem anderen, ohne Namen und ohne sprechende Adresse', () => {
		const table = start();
		expect(seen(table)).toBe(1);
		table.advance(6_000);
		table.gm('PICTURE');
		expect(seen(table)).toBe(3);
		expect(JSON.stringify(table.stage())).not.toContain('personen');
		expect(table.stage().people.every(({ name }: { name: string | null }) => name === null)).toBe(
			true,
		);
		table.advance(60_000);
		expect(seen(table)).toBe(5);
	});

	it('hält beim Buzz an und deckt Vorname und jede Person einzeln auf', () => {
		const table = start();
		table.buzz(table.a);
		table.advance(60_000);
		expect(seen(table)).toBe(1);
		table.gm('JUDGE', true);
		expect(table.master().parts).toHaveLength(6);
		table.gm('SHOW', 5);
		expect(seen(table)).toBe(2);
		expect(table.stage().people[4].name).toBe(table.master().people[4].name);
		expect(table.stage().name).toBeNull();
		table.gm('SHOW', 0);
		expect(table.stage().name).toBe(table.master().name);
		table.gm('SHOW');
		table.gm('RESULT');
		expect(table.stage().step).toBe('solved');
	});
});
