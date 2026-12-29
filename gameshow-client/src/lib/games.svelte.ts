import { API_VERSION, type ClientGame } from 'gameshow-sdk/client';
import { desktop } from './desktop';
import { session } from './session.svelte';

interface Loaded {
	game: ClientGame;
	/** Wo die öffentlichen Dateien dieses Spiels liegen. */
	base: string;
}

const loading = new Map<string, Promise<Loaded>>();
export const games = $state<{ ready: Record<string, Loaded>; failed: Record<string, string> }>({
	ready: {},
	failed: {},
});

/**
 * Die App prüft Signatur und Prüfsummen selbst und lädt aus ihrem Speicher. Im
 * Browser kommt das Spiel wie die Seite selbst direkt vom Server.
 */
async function fetchGame(hash: string): Promise<Loaded> {
	const base = desktop
		? await desktop.loadGame(session.server, hash)
		: `${session.server}/spiele/${hash}`;
	const { default: game } = (await import(/* @vite-ignore */ `${base}/client.js`)) as {
		default: ClientGame;
	};
	if (game?.apiVersion !== API_VERSION) throw new Error('Das Spiel passt nicht zu dieser App.');
	return { game, base };
}

function report(): void {
	session.ready(Object.keys(games.ready));
}

/** Lädt alles, was auf dem Server neu ist, und meldet, was bereit ist. */
export function preload(hashes: string[]): void {
	for (const hash of hashes) {
		if (loading.has(hash)) continue;

		loading.set(hash, fetchGame(hash));
		loading
			.get(hash)!
			.then((loaded) => {
				games.ready[hash] = loaded;
				delete games.failed[hash];
				report();
			})
			.catch((error: Error) => {
				console.error('Spiel nicht geladen:', error);
				games.failed[hash] = error.message;
				// Beim nächsten Stand vom Server neu versuchen.
				setTimeout(() => loading.delete(hash), 3_000);
			});
	}
}

export const announce = report;
