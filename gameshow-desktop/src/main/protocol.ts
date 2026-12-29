import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { app, protocol } from 'electron';

export const UI_ORIGIN = 'app://gameshow';

const TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ttf': 'font/ttf',
	'.woff2': 'font/woff2',
	'.mp3': 'audio/mpeg',
	'.wav': 'audio/wav',
};

const uiFolder = () =>
	app.isPackaged
		? join(process.resourcesPath, 'ui')
		: join(app.getAppPath(), '..', 'gameshow-client', 'build');

/** Wie eine richtige Webseite: mit eigener Herkunft, Kamera-Zugriff und `localStorage`. */
export const registerScheme = () =>
	protocol.registerSchemesAsPrivileged([
		{
			scheme: 'app',
			privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
		},
	]);

/** Pfad im Ordner der Oberfläche. Alles, was hinausführt, ist `null`. */
export function insideFolder(folder: string, pathname: string): string | null {
	const file = normalize(join(folder, decodeURIComponent(pathname)));
	return file.startsWith(folder + sep) ? file : null;
}

/** Liefert die Oberfläche und die geprüften Spiele aus. */
export function serveApp(readGame: (hash: string, name: string) => Promise<Buffer | null>): void {
	const folder = uiFolder();

	protocol.handle('app', async (request) => {
		const url = new URL(request.url);
		if (url.host !== 'gameshow') return new Response(null, { status: 404 });

		const answer = (content: Buffer, name: string) => {
			const type = TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream';
			const headers: Record<string, string> = {
				'Content-Type': type,
				'X-Content-Type-Options': 'nosniff',
			};
			// Musik spielt der Browser in Stücken ab.
			const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
			if (range) {
				const from = Number(range[1]);
				const to = Math.min(range[2] ? Number(range[2]) : Infinity, content.length - 1);
				if (from > to) return new Response(null, { status: 416 });
				headers['Content-Range'] = `bytes ${from}-${to}/${content.length}`;
				headers['Accept-Ranges'] = 'bytes';
				return new Response(new Uint8Array(content.subarray(from, to + 1)), {
					status: 206,
					headers,
				});
			}
			return new Response(new Uint8Array(content), { headers });
		};

		try {
			const game = /^\/games\/([0-9a-f]{64})\/(.+)$/.exec(url.pathname);
			if (game) {
				const name = decodeURIComponent(game[2]);
				const content = await readGame(game[1], name);
				return content ? answer(content, name) : new Response(null, { status: 404 });
			}

			const file = insideFolder(folder, url.pathname);
			if (!file) return new Response(null, { status: 404 });
			// Jede Adresse ohne Dateiendung ist eine Seite der Oberfläche.
			const page = extname(url.pathname) ? file : join(folder, 'index.html');
			return answer(await readFile(page), page);
		} catch {
			return new Response(null, { status: 404 });
		}
	});
}
