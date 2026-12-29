import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { ServerGame } from 'gameshow-sdk';
import { readSettings } from 'gameshow-sdk/settings';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';

const root = import.meta.dirname;
const folders = readdirSync(root).filter((name) => existsSync(`${root}/${name}/manifest.json`));

async function start(folder: string, settings: Record<string, unknown> = {}, practice = false) {
	const { default: game } = (await import(`${root}/${folder}/server/index.ts`)) as {
		default: ServerGame;
	};
	const secret = `${root}/${folder}/secret`;
	const files = Object.fromEntries(
		(existsSync(secret) ? readdirSync(secret) : [])
			.filter((name) => name.endsWith('.json'))
			.map((name) => [name, readFileSync(`${secret}/${name}`, 'utf8')]),
	);
	const table = playtest(game, { size: 2, settings, files, practice });
	table.gm('NEXT');
	return table;
}

/** Bilder bekommen beim Setzen neue Zufallsadressen, und Fotofelder haben keine Reihenfolge. */
const stable = (view: any) =>
	JSON.stringify({
		...view,
		tiles: view.tiles?.map(({ at }: { at: number }) => at).sort((a: number, b: number) => a - b),
	}).replace(/\/geheim\/\w+/g, 'bild');

describe.each(folders)('Werte von %s', (folder) => {
	it('lassen sich lesen und unverändert zurückschreiben', async () => {
		const table = await start(folder);
		table.advance(4_000);
		const before = [table.stage(), table.master(), ...table.ids.map((id) => table.player(id))];
		const { game } = table.values();
		expect(Object.keys(game).length).toBeGreaterThan(4);

		table.set(
			'game',
			Object.fromEntries(Object.entries(game).filter(([key]) => !/^(timer|count)/.test(key))),
		);
		const after = [table.stage(), table.master(), ...table.ids.map((id) => table.player(id))];
		expect(after.map(stable)).toEqual(before.map(stable));
		expect(table.fault()).toBeNull();
	});

	it('nehmen neue Einstellungen mitten im Spiel an', async () => {
		const table = await start(folder);
		const key = Object.keys(table.values().settings).find((name) =>
			['toWin', 'rounds'].includes(name),
		)!;
		table.set('settings', { [key]: 2 });
		expect(table.values().settings[key]).toBe(2);
		table.restart();
		expect(table.values().settings[key]).toBe(2);
	});
});

/**
 * Was nur der eigenen Eingabe dient. Alles andere sehen Bühne und Spieler gleich. Gehört
 * zum Spiel, dass ein Team mehr weiss, nennt sein Serverteil diese Felder in `personal`.
 */
const INPUT = ['mine', 'middle', 'markers'];

describe.each(folders)('Das Bild von %s', (folder) => {
	it('ist für Bühne, Spieler und Bank dasselbe, bis auf die Eingaben', async () => {
		const table = await start(folder);
		const { personal = [] } = (await import(`${root}/${folder}/server/index.ts`)) as {
			personal?: string[];
		};
		const same = () => {
			const shared = (view: object) =>
				Object.fromEntries(
					Object.entries(view).filter(([key]) => ![...INPUT, ...personal].includes(key)),
				);
			for (const id of table.ids) expect(shared(table.player(id))).toEqual(shared(table.stage()));
			expect(table.full('gamemaster').desk!.picture).toEqual(table.stage());
		};
		same();
		table.advance(4_000);
		same();
		table.buzz(table.a);
		same();
		table.gm('JUDGE', false);
		table.advance(300);
		same();
		table.advance(200_000);
		// Ab hier gibt es keine Eingaben mehr.
		if (personal.length) same();
		else for (const id of table.ids) expect(table.player(id)).toEqual(table.stage());
	});
});

describe.each(folders)('Die Testrunde von %s', (folder) => {
	it('hat eigene Beispiele, die im Spiel nicht vorkommen', async () => {
		const { default: game } = (await import(`${root}/${folder}/server/index.ts`)) as {
			default: ServerGame;
		};
		expect(game.practice).toBeDefined();
		const { settings } = readSettings(game.settings, {});
		for (const [key, examples] of Object.entries(game.practice!)) {
			if (!Array.isArray(examples)) continue;
			const known = ((settings[key] as unknown[]) ?? []).map((item) => JSON.stringify(item));
			for (const example of examples) expect(known).not.toContain(JSON.stringify(example));
			const field = game.settings.filter((entry) => entry.key === key);
			if (field.length) expect(readSettings(field, { [key]: examples }).problems).toEqual([]);
		}
		expect(game.check?.({ ...settings, ...game.practice }) ?? []).toEqual([]);
	});

	it('beginnt und endet ohne Fehler', async () => {
		const table = await start(folder, {}, true);
		table.advance(4_000);
		expect(table.fault()).toBeNull();
		expect(table.full('stage').game).toMatchObject({ practice: true });
		table.show.desk({ do: 'startGame', force: true });
		expect(table.full('stage').game).toMatchObject({ practice: false });
		expect(table.points()).toEqual([0, 0]);
	});
});

describe('Korrigieren', () => {
	it('verschiebt einen falschen Marker, bevor ausgewertet wird', async () => {
		const table = await start('kartenkunde');
		const { location } = table.values().game.place;
		table.set('game', { markers: { [table.b]: location }, locked: [table.b] });
		table.gm('REVEAL');
		table.gm('SHOW', table.cyan);
		table.gm('ANSWER');
		table.gm('DISTANCES');
		expect(table.points()).toEqual([0, 1]);
	});

	it('ändert das gesuchte Wort und die offenen Buchstaben', async () => {
		const table = await start('buchstabenraten');
		table.set('game', { entry: { hint: 'Stadt', word: 'Bern' } });
		table.set('game', { shown: [true, false, false, true] });
		expect(table.stage().text).toBe('Bn');
		expect(table.master().word).toBe('Bern');
	});

	it('deckt ein Feld auf, für alle gleich', async () => {
		const table = await start('gesichter');
		const { open } = table.values().game;
		table.set('game', { open: open.map((_: boolean, at: number) => at === 5) });
		for (const view of [table.stage(), table.player(table.a), table.master()]) {
			expect(view.tiles.map(({ at }: { at: number }) => at)).toEqual([5]);
		}
	});

	it('tauscht die Flagge', async () => {
		const table = await start('fun-with-flags');
		const { flag } = table.stage();
		table.set('game', { country: 'ch' });
		expect(table.master().country).toBe('Schweiz');
		expect(table.stage().flag).not.toBe(flag);
	});

	it('gibt einer Memory-Karte einen anderen Besitzer', async () => {
		const table = await start('memory');
		const cards = structuredClone(table.values().game.cards);
		cards[0].owner = table.cyan;
		table.set('game', { cards });
		expect(table.stage().cards[0].owner).toBe(table.cyan);
		expect(() => table.set('game', { open: cards.map(() => true) })).toThrow(/höchstens zwei/);
	});

	it('korrigiert Lösung und Schätzung', async () => {
		const table = await start('schaetzen');
		const { question } = table.values().game;
		table.set('game', {
			question: { ...question, answer: 50 },
			guesses: { [table.a]: 10, [table.b]: 49 },
		});
		table.gm('CLOSE');
		table.gm('SHOW', table.a);
		table.gm('SHOW', table.b);
		table.gm('ANSWER');
		expect(table.points()).toEqual([0, 1]);
	});

	it('sortiert die Karten der Reihe neu', async () => {
		const table = await start('zeitstrahl');
		table.set('game', {
			row: [
				{ title: 'Spät', year: 2000 },
				{ title: 'Früh', year: 1000 },
			],
		});
		expect(table.stage().row.map(({ title }: { title: string }) => title)).toEqual([
			'Früh',
			'Spät',
		]);
	});
});
