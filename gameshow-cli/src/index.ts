import { build, type Plugin } from 'esbuild';
import {
	createPrivateKey,
	createPublicKey,
	generateKeyPairSync,
	type KeyObject,
} from 'node:crypto';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	statSync,
	watch,
	writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { GameInfo } from 'gameshow-sdk';
import { createPackage, openPackage, parsePublicKey } from 'gameshow-sdk/package';
import { compile, compileModule } from 'svelte/compiler';

/** Der Hauptordner des Projekts: dort, wo `gameshow-sdk` liegt. */
function findRoot(from = process.cwd()): string {
	if (existsSync(join(from, 'gameshow-sdk', 'trusted-keys.json'))) return from;
	const parent = dirname(from);
	if (parent === from) throw new Error('Bitte im Projekt gameshow-web ausführen.');
	return findRoot(parent);
}

const root = findRoot();
const gamesDir = join(root, 'games');
const devKey = join(root, '.keys', 'dev.pem');
/** Der Schlüssel für Veröffentlichungen liegt bewusst ausserhalb des Projekts. */
const releaseKey = join(homedir(), '.gameshow', 'signierschluessel.pem');

const publicText = (key: KeyObject) =>
	createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64');

function newKey(path: string): KeyObject {
	const { privateKey } = generateKeyPairSync('ed25519');
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600 });
	return privateKey;
}

/** Womit unterschrieben wird: Umgebung (GitHub), Schlüsseldatei oder Entwicklerschlüssel. */
function signingKey(): KeyObject {
	if (process.env.GSGAME_KEY) return createPrivateKey(process.env.GSGAME_KEY);
	if (process.env.RELEASE === '1') {
		if (existsSync(releaseKey)) return createPrivateKey(readFileSync(releaseKey));
		throw new Error('Kein Schlüssel für Veröffentlichungen. Einmalig: yarn gsgame keygen');
	}

	const key = existsSync(devKey) ? createPrivateKey(readFileSync(devKey)) : newKey(devKey);
	writeFileSync(join(root, '.keys', 'dev.pub'), publicText(key));
	return key;
}

const sveltePlugin: Plugin = {
	name: 'svelte',
	setup(b) {
		b.onLoad({ filter: /\.svelte$/ }, ({ path }) => {
			const { js, warnings } = compile(readFileSync(path, 'utf8'), {
				filename: path,
				generate: 'client',
				css: 'injected',
			});
			return {
				contents: js.code,
				loader: 'ts',
				resolveDir: dirname(path),
				warnings: warnings.map(({ message, start }) => ({
					text: message,
					location: start && { file: path, line: start.line, column: start.column },
				})),
			};
		});
		b.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => {
			const { code } = await import('esbuild').then((esbuild) =>
				esbuild.transform(readFileSync(path, 'utf8'), { loader: 'ts', target: 'esnext' }),
			);
			return { contents: compileModule(code, { filename: path }).js.code, loader: 'js' };
		});
	},
};

function readTree(folder: string, prefix = ''): Record<string, Uint8Array> {
	if (!existsSync(folder)) return {};
	const files: Record<string, Uint8Array> = {};

	for (const name of readdirSync(folder).sort()) {
		if (name.startsWith('.')) continue;
		const path = join(folder, name);
		if (statSync(path).isDirectory()) Object.assign(files, readTree(path, `${prefix}${name}/`));
		else files[`${prefix}${name}`] = new Uint8Array(readFileSync(path));
	}
	return files;
}

async function bundle(entry: string, side: 'server' | 'client'): Promise<Uint8Array> {
	const { outputFiles } = await build({
		entryPoints: [entry],
		bundle: true,
		write: false,
		minify: side === 'client',
		platform: side === 'server' ? 'node' : 'browser',
		format: side === 'server' ? 'cjs' : 'esm',
		target: side === 'server' ? 'node22' : 'chrome130',
		conditions: side === 'server' ? [] : ['svelte', 'browser', 'production'],
		loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl' },
		plugins: [sveltePlugin],
		legalComments: 'none',
		logLevel: 'warning',
		...(side === 'client' && { define: { 'process.env.NODE_ENV': '"production"' } }),
	});
	return outputFiles[0].contents;
}

async function pack(folder: string, out = join(gamesDir, 'dist')): Promise<string> {
	const info = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as GameInfo;
	const [server, client] = await Promise.all([
		bundle(join(folder, 'server', 'index.ts'), 'server'),
		bundle(join(folder, 'client', 'index.ts'), 'client'),
	]);
	const key = signingKey();
	const bytes = createPackage(
		info,
		{
			'server.js': server,
			'client.js': client,
			'regeln.md': new Uint8Array(readFileSync(join(folder, 'regeln.md'))),
			...readTree(join(folder, 'assets'), 'assets/'),
			...readTree(join(folder, 'secret'), 'secret/'),
		},
		key,
	);
	// Fängt unerlaubte Dateinamen ab, bevor sie erst der Server ablehnt.
	openPackage(bytes, [createPublicKey(key)]);

	mkdirSync(out, { recursive: true });
	const file = join(out, `${info.id}.gsgame`);
	writeFileSync(`${file}.neu`, bytes);
	renameSync(`${file}.neu`, file);
	console.log(
		`${info.name} ${info.version}: ${relative(process.cwd(), file)} (${Math.round(bytes.length / 1024)} KB)`,
	);
	return file;
}

const allGames = () =>
	readdirSync(gamesDir)
		.map((name) => join(gamesDir, name))
		.filter((folder) => existsSync(join(folder, 'manifest.json')));

const folderOf = (name: string) =>
	existsSync(join(gamesDir, name, 'manifest.json')) ? join(gamesDir, name) : resolve(name);

async function dev(): Promise<void> {
	await Promise.all(allGames().map((folder) => pack(folder)));
	const timers = new Map<string, NodeJS.Timeout>();

	watch(gamesDir, { recursive: true }, (_event, file) => {
		const name = file?.toString().split(/[\\/]/)[0] ?? '';
		// Gemeinsamer Code betrifft alle Spiele.
		const folders =
			name === 'shared' ? allGames() : allGames().filter((folder) => basename(folder) === name);
		for (const folder of folders) {
			clearTimeout(timers.get(folder));
			timers.set(
				folder,
				setTimeout(() => {
					pack(folder).catch((error) => console.error((error as Error).message));
				}, 200),
			);
		}
	});
	console.log('Warte auf Änderungen in games/ …');
}

function create(id: string): void {
	if (!/^[a-z][a-z0-9-]{1,40}$/.test(id)) {
		throw new Error('Der Name darf nur Kleinbuchstaben, Zahlen und Bindestriche haben.');
	}
	const folder = join(gamesDir, id);
	if (existsSync(folder)) throw new Error(`games/${id} gibt es schon.`);

	const files = readTree(join(root, 'gameshow-cli', 'vorlage'));
	for (const [name, content] of Object.entries(files)) {
		const target = join(folder, name);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, new TextDecoder().decode(content).replaceAll('NEUES_SPIEL', id));
	}
	console.log(`games/${id} angelegt. Danach: yarn gsgame dev`);
}

function keygen(): void {
	const key = existsSync(releaseKey)
		? createPrivateKey(readFileSync(releaseKey))
		: newKey(releaseKey);
	const path = join(root, 'gameshow-sdk', 'trusted-keys.json');
	const keys = JSON.parse(readFileSync(path, 'utf8')) as string[];
	const own = publicText(key);

	if (!keys.includes(own)) {
		writeFileSync(path, `${JSON.stringify([...keys, own], null, '\t')}\n`);
	}
	console.log(`Privater Schlüssel: ${releaseKey}`);
	console.log('Sichere ihn an einem zweiten Ort und gib ihn nie weiter.');
	console.log('Für GitHub: Inhalt der Datei als Secret GSGAME_KEY hinterlegen.');
	console.log('Der öffentliche Teil steht jetzt in gameshow-sdk/trusted-keys.json.');
}

function check(file: string): void {
	const keys = [
		...(JSON.parse(
			readFileSync(join(root, 'gameshow-sdk', 'trusted-keys.json'), 'utf8'),
		) as string[]),
		...(existsSync(join(root, '.keys', 'dev.pub'))
			? [readFileSync(join(root, '.keys', 'dev.pub'), 'utf8').trim()]
			: []),
	].map(parsePublicKey);
	const { manifest, hash } = openPackage(new Uint8Array(readFileSync(file)), keys);
	console.log(`${manifest.name} ${manifest.version} ist in Ordnung.`);
	console.log(`Prüfsumme ${hash}, ${Object.keys(manifest.files).length} Dateien`);
}

const HELP = `gsgame new <name>      legt ein neues Spiel unter games/ an
gsgame dev             baut alle Spiele und bei jeder Änderung neu
gsgame pack <name>     baut und unterschreibt ein Paket (--all für alle)
gsgame check <datei>   prüft ein Paket
gsgame keygen          erstellt den Schlüssel für Veröffentlichungen`;

export async function main([command, ...args]: string[]): Promise<void> {
	try {
		if (command === 'pack' && args[0]) {
			await Promise.all(
				(args[0] === '--all' ? allGames() : [folderOf(args[0])]).map((f) => pack(f)),
			);
		} else if (command === 'dev') await dev();
		else if (command === 'new' && args[0]) create(args[0]);
		else if (command === 'check' && args[0]) check(args[0]);
		else if (command === 'keygen') keygen();
		else console.log(HELP);
	} catch (error) {
		console.error((error as Error).message);
		process.exitCode = 1;
	}
}
