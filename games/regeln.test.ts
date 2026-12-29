import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { ServerGame } from 'gameshow-sdk';
import { rulesText } from 'gameshow-sdk/rules';
import { readSettings } from 'gameshow-sdk/settings';
import { describe, expect, it } from 'vitest';

const folders = readdirSync(import.meta.dirname).filter((name) =>
	existsSync(`${import.meta.dirname}/${name}/manifest.json`),
);

describe.each(folders)('Regeln von %s', (folder) => {
	it('haben keine offenen Platzhalter und starten mit den Standardwerten', async () => {
		const path = `${import.meta.dirname}/${folder}`;
		const { default: game } = (await import(`${path}/server/index.ts`)) as { default: ServerGame };
		const { settings, problems } = readSettings(game.settings, {});
		expect(problems).toEqual([]);

		const text = readFileSync(`${path}/regeln.md`, 'utf8');
		for (const line of [rulesText(text, true, settings), rulesText(text, false, settings)]) {
			expect(line).not.toMatch(/[[\]{}|]|undefined|NaN/);
			expect(line.length).toBeGreaterThan(5);
		}
		// Allein gegen allein gibt es keine Teams, und niemand ist «die anderen».
		const alone = rulesText(text, false, settings);
		expect(alone).not.toMatch(/Team|Partner|abwechselnd|die anderen|einer von euch|\/\//);
		expect(rulesText(text, true, settings)).toMatch(/Team/);
	});
});
