import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Manifest } from 'gameshow-sdk';
import {
	checkFile,
	isServerOnly,
	packageHash,
	parsePublicKey,
	readManifest,
} from 'gameshow-sdk/package';

declare const __TRUSTED_KEYS__: string[];

const HASH = /^[0-9a-f]{64}$/;
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Speicher für Spiele. Signatur und jede Datei werden beim Laden und bei jedem
 * Lesen geprüft: Eine veränderte Datei auf der Festplatte läuft nie.
 */
export function createGameCache(
	folder: string,
	trustedKeys = typeof __TRUSTED_KEYS__ === 'undefined' ? [] : __TRUSTED_KEYS__.map(parsePublicKey),
) {
	const manifests = new Map<string, Manifest>();
	const running = new Map<string, Promise<string>>();
	const pathOf = (hash: string, name: string) => join(folder, hash, name);

	async function manifestOf(hash: string): Promise<Manifest> {
		const known = manifests.get(hash);
		if (known) return known;
		const raw = new Uint8Array(await readFile(pathOf(hash, 'manifest.json')));
		if (packageHash(raw) !== hash) throw new Error('Das gespeicherte Spiel ist beschädigt.');
		const signature = new Uint8Array(await readFile(pathOf(hash, 'manifest.sig')));
		const manifest = readManifest(raw, signature, trustedKeys);
		manifests.set(hash, manifest);
		return manifest;
	}

	const publicFiles = (manifest: Manifest) =>
		Object.keys(manifest.files).filter((name) => !isServerOnly(name));

	async function read(hash: string, name: string): Promise<Buffer | null> {
		if (!HASH.test(hash)) return null;
		const manifest = await manifestOf(hash);
		if (!publicFiles(manifest).includes(name)) return null;
		const content = await readFile(pathOf(hash, name));
		checkFile(manifest, name, content);
		return content;
	}

	async function complete(hash: string): Promise<boolean> {
		try {
			const manifest = await manifestOf(hash);
			await Promise.all(publicFiles(manifest).map((name) => read(hash, name)));
			return true;
		} catch {
			manifests.delete(hash);
			return false;
		}
	}

	async function download(server: string, hash: string): Promise<void> {
		const base = new URL(server);
		if (!/^https?:$/.test(base.protocol)) throw new Error('Unerlaubte Adresse.');

		const get = async (name: string) => {
			const path = name.split('/').map(encodeURIComponent).join('/');
			const response = await fetch(new URL(`/spiele/${hash}/${path}`, base));
			if (!response.ok) throw new Error(`Datei fehlt auf dem Server: ${name}`);
			return new Uint8Array(await response.arrayBuffer());
		};

		const [raw, signature] = await Promise.all([get('manifest.json'), get('manifest.sig')]);
		if (packageHash(raw) !== hash) throw new Error('Der Server liefert ein anderes Spiel.');
		const manifest = readManifest(raw, signature, trustedKeys);

		// Erst vollständig in einen Nebenordner, dann an seinen Platz.
		const draft = join(folder, `${hash}.neu`);
		await rm(draft, { recursive: true, force: true });
		const save = async (name: string, content: Uint8Array) => {
			const path = join(draft, name);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, content);
		};
		await Promise.all([
			save('manifest.json', raw),
			save('manifest.sig', signature),
			...publicFiles(manifest).map(async (name) => {
				const content = await get(name);
				checkFile(manifest, name, content);
				await save(name, content);
			}),
		]);
		await rm(join(folder, hash), { recursive: true, force: true });
		await rename(draft, join(folder, hash));
	}

	/** Alte Versionen, die lange niemand geladen hat. */
	async function cleanUp(): Promise<void> {
		for (const name of await readdir(folder).catch(() => [])) {
			const path = join(folder, name);
			const { mtimeMs } = await stat(path);
			if (Date.now() - mtimeMs > KEEP_MS) await rm(path, { recursive: true, force: true });
		}
	}
	void cleanUp().catch(() => undefined);

	return {
		read,
		load(server: string, hash: string): Promise<string> {
			if (!HASH.test(hash)) return Promise.reject(new Error('Ungültige Prüfsumme.'));
			if (!running.has(hash)) {
				running.set(
					hash,
					(async () => {
						if (!(await complete(hash))) await download(server, hash);
						return `app://gameshow/games/${hash}`;
					})().finally(() => running.delete(hash)),
				);
			}
			return running.get(hash)!;
		},
	};
}
