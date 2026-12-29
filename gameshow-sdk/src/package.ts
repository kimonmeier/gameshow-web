import { createHash, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { API_VERSION, type GameInfo, type Manifest } from './index';

export interface GamePackage {
	manifest: Manifest;
	/** Prüfsumme des Manifests. Damit ist jede Datei festgelegt. */
	hash: string;
	manifestRaw: Uint8Array;
	signature: Uint8Array;
	files: Record<string, Uint8Array>;
}

const MAX_PACKAGE_BYTES = 200 * 1024 * 1024;
const FILE_NAME =
	/^(server\.js|client\.js|regeln\.md|(assets|secret)\/[\w-][\w. -]*(\/[\w-][\w. -]*)*)$/;
const GAME_ID = /^[a-z][a-z0-9-]{1,40}$/;

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

/** Diese Dateien verlassen den Server nie. */
export const isServerOnly = (name: string) => name === 'server.js' || name.startsWith('secret/');

export function createPackage(
	info: GameInfo,
	files: Record<string, Uint8Array>,
	privateKey: KeyObject,
): Uint8Array {
	const hashes = Object.fromEntries(
		Object.keys(files)
			.sort()
			.map((name) => [name, sha256(files[name])]),
	);
	const raw = strToU8(JSON.stringify({ ...info, files: hashes }, null, '\t'));

	return zipSync({
		'manifest.json': raw,
		'manifest.sig': new Uint8Array(sign(null, raw, privateKey)),
		...files,
	});
}

/** Prüft Signatur und Form des Manifests. */
export function readManifest(
	raw: Uint8Array | undefined,
	signature: Uint8Array | undefined,
	trustedKeys: KeyObject[],
): Manifest {
	if (!raw || !signature || !trustedKeys.some((key) => verify(null, raw, key, signature))) {
		throw new Error('Signatur ungültig: Das Spiel stammt nicht von einer bekannten Quelle.');
	}

	const manifest = JSON.parse(strFromU8(raw)) as Manifest;

	if (manifest.apiVersion !== API_VERSION) {
		throw new Error('Das Spiel passt nicht zu dieser App-Version.');
	}
	if (!GAME_ID.test(manifest.id) || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
		throw new Error('Das Manifest ist unvollständig.');
	}
	for (const name of Object.keys(manifest.files)) {
		if (!FILE_NAME.test(name)) throw new Error(`Unerlaubter Dateiname: ${name}`);
	}

	return manifest;
}

/** Vergleicht eine einzelne Datei mit dem Manifest. */
export function checkFile(manifest: Manifest, name: string, content: Uint8Array | undefined): void {
	const expected = Object.hasOwn(manifest.files, name) ? manifest.files[name] : undefined;

	if (!content || !expected || sha256(content) !== expected) {
		throw new Error(`Datei verändert oder fehlt: ${name}`);
	}
}

export const packageHash = (manifestRaw: Uint8Array) => sha256(manifestRaw);

function unpack(bytes: Uint8Array): Record<string, Uint8Array> {
	let total = 0;
	try {
		return unzipSync(bytes, {
			filter: (file) => {
				total += file.originalSize;
				if (total > MAX_PACKAGE_BYTES) throw new Error('zu gross');
				return true;
			},
		});
	} catch {
		throw new Error(
			total > MAX_PACKAGE_BYTES
				? 'Das Paket ist zu gross.'
				: 'Die Datei ist kein lesbares Spielpaket.',
		);
	}
}

/** Öffnet ein Paket und prüft Signatur, Namen und jede Datei. */
export function openPackage(bytes: Uint8Array, trustedKeys: KeyObject[]): GamePackage {
	const { 'manifest.json': raw, 'manifest.sig': signature, ...files } = unpack(bytes);
	const manifest = readManifest(raw, signature, trustedKeys);

	for (const name of new Set([...Object.keys(files), ...Object.keys(manifest.files)])) {
		checkFile(manifest, name, files[name]);
	}
	for (const name of ['server.js', 'client.js', 'regeln.md']) {
		if (!files[name]) throw new Error(`Im Paket fehlt ${name}.`);
	}

	return { manifest, hash: packageHash(raw), manifestRaw: raw, signature, files };
}

/** Öffentlicher Schlüssel aus der Textform in `trusted-keys.json`. */
export const parsePublicKey = (base64: string) =>
	createPublicKey({ key: Buffer.from(base64, 'base64'), format: 'der', type: 'spki' });
