import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GameInfo } from 'gameshow-sdk';
import { createPackage, openPackage } from 'gameshow-sdk/package';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGameCache } from './games';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const text = (value: string) => new TextEncoder().encode(value);
const info: GameInfo = {
	id: 'test',
	name: 'Test',
	version: '1.0.0',
	description: '',
	apiVersion: 1,
};
const game = openPackage(
	createPackage(
		info,
		{
			'server.js': text('Lösung'),
			'client.js': text('export default 1'),
			'regeln.md': text('Regeln'),
			'assets/ton 1.mp3': text('ton'),
		},
		privateKey,
	),
	[publicKey],
);

describe('Speicher für Spiele', () => {
	let folder: string;
	let server: Server;
	let url: string;
	let requested: string[];
	let files: Record<string, Uint8Array>;

	beforeEach(async () => {
		folder = mkdtempSync(join(tmpdir(), 'spiele-'));
		requested = [];
		files = { ...game.files, 'manifest.json': game.manifestRaw, 'manifest.sig': game.signature };
		server = createServer((request, response) => {
			const name = decodeURIComponent(request.url!.split('/').slice(3).join('/'));
			requested.push(name);
			response.writeHead(files[name] ? 200 : 404).end(files[name]);
		});
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	afterEach(() => {
		server.close();
		rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
	});

	it('lädt ein Spiel einmal und nie den Serverteil', async () => {
		const cache = createGameCache(folder, [publicKey]);
		const [a, b] = await Promise.all([cache.load(url, game.hash), cache.load(url, game.hash)]);
		expect(a).toBe(b);
		expect(requested.sort()).toEqual([
			'assets/ton 1.mp3',
			'client.js',
			'manifest.json',
			'manifest.sig',
			'regeln.md',
		]);
		expect(String(await cache.read(game.hash, 'client.js'))).toBe('export default 1');
		expect(await cache.read(game.hash, 'server.js')).toBeNull();
		expect(await cache.read(game.hash, '../../x')).toBeNull();

		requested.length = 0;
		await createGameCache(folder, [publicKey]).load(url, game.hash);
		expect(requested).toEqual([]);
	});

	it('lehnt fremde und unterwegs veränderte Spiele ab', async () => {
		const other = generateKeyPairSync('ed25519').publicKey;
		await expect(createGameCache(folder, [other]).load(url, game.hash)).rejects.toThrow(/Signatur/);
		files['client.js'] = text('böse');
		await expect(createGameCache(folder, [publicKey]).load(url, game.hash)).rejects.toThrow(
			/verändert/,
		);
	});

	it('führt eine auf der Festplatte veränderte Datei nicht aus und lädt sie neu', async () => {
		await createGameCache(folder, [publicKey]).load(url, game.hash);
		const path = join(folder, game.hash, 'client.js');
		writeFileSync(path, 'böse');
		const cache = createGameCache(folder, [publicKey]);
		await expect(cache.read(game.hash, 'client.js')).rejects.toThrow(/verändert/);
		await cache.load(url, game.hash);
		expect(readFileSync(path, 'utf8')).toBe('export default 1');
	});
});
