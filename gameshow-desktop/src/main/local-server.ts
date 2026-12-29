import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { app, utilityProcess, type UtilityProcess } from 'electron';

interface LocalServer {
	url: string;
	secret: string;
	/** Adressen für die anderen im Heimnetz. */
	addresses: string[];
}

const PORT = 3001;
let child: UtilityProcess | null = null;
let running: Promise<LocalServer> | null = null;

const resource = (packaged: string, development: string) =>
	app.isPackaged
		? join(process.resourcesPath, packaged)
		: join(app.getAppPath(), '..', development);

const addresses = (port: number) =>
	Object.values(networkInterfaces())
		.flat()
		.filter(
			(entry) =>
				entry?.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.'),
		)
		.map((entry) => `${entry!.address}:${port}`)
		// Das Heimnetz zuerst, virtuelle Netze danach.
		.sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));

async function launch(data: string, secret: string): Promise<LocalServer> {
	const entry = join(resource('server', 'gameshow-server/dist'), 'index.mjs');
	if (!existsSync(entry)) throw new Error('Der Server fehlt. Zuerst: yarn build');

	const process_ = utilityProcess.fork(entry, [], {
		serviceName: 'Gameshow-Server',
		stdio: 'pipe',
		cwd: app.getPath('userData'),
		env: {
			...process.env,
			PORT: String(PORT),
			HOST: '0.0.0.0',
			DATA_DIR: data,
			GAMES_DIR: resource('games', 'games/dist'),
			GAMEMASTER_SECRET: secret,
		},
	});
	child = process_;
	let output = '';
	process_.stderr?.on('data', (chunk) => (output += chunk));

	const port = await new Promise<number>((resolve, reject) => {
		process_.once('message', ({ port }: { port: number }) => resolve(port));
		process_.once('exit', () =>
			reject(
				new Error(
					/EADDRINUSE/.test(output)
						? 'Auf diesem PC läuft schon ein Gameshow-Server.'
						: 'Der Server ist nicht gestartet.',
				),
			),
		);
	});
	process_.once('exit', () => {
		if (child === process_) {
			child = null;
			running = null;
		}
	});
	return { url: `http://127.0.0.1:${port}`, secret, addresses: addresses(port) };
}

export function startLocalServer(data: string, secret: string): Promise<LocalServer> {
	running ??= launch(data, secret).catch((error) => {
		child = null;
		running = null;
		throw error;
	});
	return running;
}

export function stopLocalServer(): Promise<void> {
	const process_ = child;
	if (!process_) return Promise.resolve();
	return new Promise((resolve) => {
		const timer = setTimeout(() => process_.kill(), 3_000);
		process_.once('exit', () => {
			clearTimeout(timer);
			resolve();
		});
		process_.postMessage('stop');
	});
}
