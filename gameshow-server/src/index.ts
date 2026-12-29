import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { watch } from 'node:fs';
import { resolve } from 'node:path';
import { parsePublicKey } from 'gameshow-sdk/package';
import { startServer } from './app';

declare const __TRUSTED_KEYS__: string[];

const env = process.env;
const port = Number(env.PORT ?? 3001);
const secret = env.GAMEMASTER_SECRET?.trim() || randomBytes(9).toString('base64url');
const games = resolve(env.GAMES_DIR ?? '../games/dist');

const server = await startServer({
	port,
	host: env.HOST,
	data: resolve(env.DATA_DIR ?? './data'),
	games,
	secret,
	stageKey: env.STAGE_KEY?.trim() || undefined,
	trustedKeys: __TRUSTED_KEYS__.map(parsePublicKey),
	trustProxy: env.TRUST_PROXY === '1',
});

console.log(`Gameshow-Server läuft auf Port ${server.port}`);
console.log(
	`Spiele: ${
		server.library
			.list()
			.map((game) => game.name)
			.join(', ') || 'keine'
	}`,
);
if (!env.GAMEMASTER_SECRET?.trim()) {
	console.warn(`GAMEMASTER_SECRET ist nicht gesetzt. Passwort für diesen Lauf: ${secret}`);
}

if (env.WATCH_GAMES === '1') {
	let timer: NodeJS.Timeout | undefined;
	watch(games, () => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			server.reloadGames();
			console.log('Spiele neu geladen');
		}, 300);
	});
}

// Die Show muss auch einen Fehler überstehen, den niemand vorausgesehen hat.
process.on('uncaughtException', (error) => console.error('Unerwarteter Fehler:', error));
process.on('unhandledRejection', (error) => console.error('Unerwarteter Fehler:', error));

const stop = () => void server.stop().finally(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
// Aus der Desktop-App gestartet: Sie sagt so Bescheid, wenn sie zugeht.
process.on('message', (message) => message === 'stop' && stop());
process.send?.({ port: server.port });
(process as any).parentPort?.on(
	'message',
	({ data }: { data: string }) => data === 'stop' && stop(),
);
(process as any).parentPort?.postMessage({ port: server.port });
