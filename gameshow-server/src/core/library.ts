import { randomBytes } from 'node:crypto';
import { createHash, type KeyObject } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { GameSettings, GameSummary } from 'gameshow-lib/protocol';
import { API_VERSION, type ServerGame } from 'gameshow-sdk';
import { isServerOnly, openPackage, type GamePackage } from 'gameshow-sdk/package';
import { readSettings } from 'gameshow-sdk/settings';
import { readJson, writeFileSafely } from './json-file';

export interface InstalledGame {
	package: GamePackage;
	server: ServerGame;
	rules: string;
	/** Hochgeladen, also entfernbar. Sonst mit dem Server ausgeliefert. */
	file: string | null;
}

interface Saved {
	settings: Record<string, unknown>;
	/** Pro Liste die Kennungen gespielter Einträge. */
	used: Record<string, string[]>;
}

const load = createRequire(join(process.cwd(), 'spiel.js'));
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** Neuer als, für Versionen wie 1.12.3. */
export function newer(a: string, b: string): boolean {
	const [x, y] = [a, b].map((version) => version.split('.').map(Number));
	const at = x.findIndex((part, index) => part !== y[index]);
	return at >= 0 && x[at] > y[at];
}

/** Kennung eines Eintrags. Ändert sich der Inhalt, gilt er wieder als neu. */
const fingerprint = (item: unknown) =>
	createHash('sha256').update(JSON.stringify(item)).digest('hex').slice(0, 16);

const IMAGE_TYPES: [string, number[]][] = [
	['image/png', [0x89, 0x50, 0x4e, 0x47]],
	['image/jpeg', [0xff, 0xd8, 0xff]],
	['image/webp', [0x52, 0x49, 0x46, 0x46]],
];

export function imageType(bytes: Uint8Array): string | null {
	return IMAGE_TYPES.find(([, start]) => start.every((byte, i) => bytes[i] === byte))?.[0] ?? null;
}

/** Installierte Spiele, ihre Einstellungen und hochgeladene Bilder. */
export class Library {
	private readonly games = new Map<string, InstalledGame>();

	/**
	 * @param builtin Ordner mit Paketen, die zum Server gehören
	 * @param data Ordner für alles, was dazukommt
	 */
	constructor(
		private readonly builtin: string,
		private readonly data: string,
		private readonly trustedKeys: KeyObject[],
	) {
		this.reload();
	}

	/** Liest alle Pakete neu ein. Von jedem Spiel gilt die neuste Version. */
	reload(): void {
		this.games.clear();

		for (const [folder, removable] of [
			[this.builtin, false],
			[join(this.data, 'spiele'), true],
		] as const) {
			if (!existsSync(folder)) continue;

			for (const name of readdirSync(folder).filter((file) => file.endsWith('.gsgame'))) {
				const path = join(folder, name);

				try {
					const game = this.open(readFileSync(path), removable ? path : null);
					const current = this.games.get(game.package.manifest.id);

					if (!current || newer(game.package.manifest.version, current.package.manifest.version)) {
						this.games.set(game.package.manifest.id, game);
					}
				} catch (error) {
					console.error(`${basename(path)} übersprungen:`, (error as Error).message);
				}
			}
		}
	}

	private open(bytes: Uint8Array, file: string | null): InstalledGame {
		const opened = openPackage(bytes, this.trustedKeys);
		const module: { exports: { default?: ServerGame } } = { exports: {} };

		// Ein signiertes Spiel darf auf dem Server alles, darum die Prüfung davor.
		new Function('module', 'exports', 'require', text(opened.files['server.js']))(
			module,
			module.exports,
			load,
		);

		const server = module.exports.default;
		if (server?.apiVersion !== API_VERSION) {
			throw new Error('Das Spiel passt nicht zu dieser Server-Version.');
		}

		return { package: opened, server, rules: text(opened.files['regeln.md']), file };
	}

	/** Prüft und speichert ein hochgeladenes Paket. */
	install(bytes: Uint8Array): InstalledGame {
		const game = this.open(bytes, null);
		const { id, version, name } = game.package.manifest;
		const current = this.games.get(id);

		if (current && newer(current.package.manifest.version, version)) {
			throw new Error(
				`${name} ${current.package.manifest.version} ist schon installiert und neuer.`,
			);
		}
		if (
			current?.package.manifest.version === version &&
			current.package.hash !== game.package.hash
		) {
			throw new Error(`${name} ${version} gibt es schon mit anderem Inhalt. Erhöhe die Version.`);
		}

		const file = join(this.data, 'spiele', `${id}-${version}.gsgame`);
		writeFileSafely(file, bytes);
		if (current?.file && current.file !== file) unlinkSync(current.file);

		const installed = { ...game, file };
		this.games.set(id, installed);
		return installed;
	}

	/** Entfernt ein hochgeladenes Paket. Gab es eine mitgelieferte Version, gilt wieder diese. */
	remove(id: string): void {
		const game = this.games.get(id);
		if (!game?.file) throw new Error('Mitgelieferte Spiele lassen sich nicht entfernen.');
		unlinkSync(game.file);
		this.reload();
	}

	get(id: string): InstalledGame | undefined {
		return this.games.get(id);
	}

	byHash(hash: string): InstalledGame | undefined {
		return [...this.games.values()].find((game) => game.package.hash === hash);
	}

	list(): GameSummary[] {
		return [...this.games.values()]
			.map(({ package: { manifest, hash }, server }) => ({
				id: manifest.id,
				name: manifest.name,
				version: manifest.version,
				description: manifest.description,
				apiVersion: manifest.apiVersion,
				hash,
				teamSizes: server.teamSizes,
			}))
			.sort((a, b) => a.name.localeCompare(b.name, 'de'));
	}

	/** Datei für die Apps. Serverteil und Lösungen gibt es hier nicht. */
	publicFile(hash: string, name: string): Uint8Array | undefined {
		const game = this.byHash(hash);
		if (!game || isServerOnly(name)) return undefined;
		if (name === 'manifest.json') return game.package.manifestRaw;
		if (name === 'manifest.sig') return game.package.signature;
		return Object.hasOwn(game.package.files, name) ? game.package.files[name] : undefined;
	}

	private settingsPath = (id: string) => join(this.data, 'einstellungen', `${id}.json`);

	private saved(id: string): Saved {
		const saved = readJson(this.settingsPath(id));
		return { settings: saved?.settings ?? {}, used: saved?.used ?? {} };
	}

	settings(id: string): GameSettings | null {
		const game = this.games.get(id);
		if (!game) return null;

		const saved = this.saved(id);
		const { settings, problems } = readSettings(game.server.settings, saved.settings);
		if (!problems.length) problems.push(...(game.server.check?.(settings) ?? []));
		const used = Object.fromEntries(
			game.server.settings
				.filter((field) => field.type === 'list')
				.map(({ key }) => [
					key,
					(settings[key] as unknown[]).map((item) =>
						(saved.used[key] ?? []).includes(fingerprint(item)),
					),
				]),
		);

		return { fields: game.server.settings, settings, used, problems };
	}

	saveSettings(id: string, settings: unknown): GameSettings | null {
		const game = this.games.get(id);
		if (!game) return null;

		const read = readSettings(game.server.settings, settings);
		// Eine halb ausgefüllte Frage darf liegen bleiben, starten lässt sie sich nicht.
		this.write(id, { ...this.saved(id), settings: read.settings });
		return this.settings(id);
	}

	markUsed(id: string, list: string, item: unknown): void {
		const saved = this.saved(id);
		saved.used[list] = [...new Set([...(saved.used[list] ?? []), fingerprint(item)])];
		this.write(id, saved);
	}

	/** Setzt für jeden Eintrag einer Liste, ob er schon gespielt ist. */
	setUsed(id: string, list: string, flags: boolean[]): void {
		const items = (this.settings(id)?.settings[list] ?? []) as unknown[];
		const saved = this.saved(id);
		saved.used[list] = items.filter((_, at) => flags[at]).map(fingerprint);
		this.write(id, saved);
	}

	resetUsed(id: string, list: string): GameSettings | null {
		const saved = this.saved(id);
		delete saved.used[list];
		this.write(id, saved);
		return this.settings(id);
	}

	private write(id: string, saved: Saved): void {
		writeFileSafely(this.settingsPath(id), JSON.stringify(saved));
	}

	saveUpload(bytes: Uint8Array): string {
		if (!imageType(bytes)) throw new Error('Nur PNG, JPEG oder WebP.');
		const id = randomBytes(16).toString('hex');
		writeFileSafely(join(this.data, 'bilder', id), bytes);
		return `upload:${id}`;
	}

	readUpload(id: string): Uint8Array | undefined {
		if (!/^[0-9a-f]{32}$/.test(id)) return undefined;
		const path = join(this.data, 'bilder', id);
		return existsSync(path) ? readFileSync(path) : undefined;
	}

	/** Bild für eine Runde: hochgeladen oder aus `secret/` des Pakets. */
	readSecret(game: InstalledGame, path: string): Uint8Array {
		const file = path.startsWith('upload:')
			? this.readUpload(path.slice(7))
			: game.package.files[path.startsWith('secret/') ? path : `secret/${path}`];

		if (!file) throw new Error(`Datei fehlt: ${path}`);
		return file;
	}

	ensureFolders(): void {
		for (const name of ['spiele', 'einstellungen', 'bilder']) {
			mkdirSync(join(this.data, name), { recursive: true });
		}
	}
}
