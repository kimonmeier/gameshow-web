import type { IncomingMessage, ServerResponse } from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { MIN_PROTOCOL_VERSION, PROTOCOL_VERSION } from 'gameshow-lib/protocol';
import { imageType, type Library } from './core/library';
import type { Limiter } from './core/limiter';
import type { Show } from './core/show';

const TYPES: Record<string, string> = {
	js: 'text/javascript',
	json: 'application/json',
	svg: 'image/svg+xml',
	png: 'image/png',
	jpg: 'image/jpeg',
	webp: 'image/webp',
	mp3: 'audio/mpeg',
	woff2: 'font/woff2',
};
const MAX_UPLOAD = 100 * 1024 * 1024;

const digest = (value: string) => createHash('sha256').update(value).digest();
/** Vergleicht, ohne über die Dauer etwas zu verraten. */
export const sameSecret = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Hinter einem Proxy kommt die Adresse aus dem Kopf der Anfrage. */
export const addressOf = (request: IncomingMessage, trustProxy: boolean) =>
	(trustProxy &&
		String(request.headers['x-forwarded-for'] ?? '')
			.split(',')
			.at(-1)
			?.trim()) ||
	request.socket.remoteAddress ||
	'?';

function body(request: IncomingMessage): Promise<Uint8Array> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		request.on('data', (chunk: Buffer) => {
			size += chunk.length;
			if (size > MAX_UPLOAD) {
				reject(new Error('Die Datei ist zu gross.'));
				request.destroy();
			} else chunks.push(chunk);
		});
		request.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
		request.on('error', reject);
	});
}

export function createHttpHandler(options: {
	show: Show;
	library: Library;
	limiter: Limiter;
	secret: string;
	trustProxy: boolean;
	changed: () => void;
}) {
	const { show, library, limiter, secret, trustProxy, changed } = options;

	return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
		// Erlaubt, weil nichts über Cookies läuft: Wer darf, zeigt sein Passwort im Kopf.
		response.setHeader('Access-Control-Allow-Origin', '*');
		response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
		response.setHeader('X-Content-Type-Options', 'nosniff');

		const send = (status: number, content: string | Uint8Array, type = 'application/json') => {
			response.writeHead(status, { 'Content-Type': type });
			response.end(content);
		};
		const json = (status: number, value: unknown) => send(status, JSON.stringify(value));

		try {
			const { pathname } = new URL(request.url ?? '/', 'http://server');

			if (request.method === 'OPTIONS') return void response.writeHead(204).end();

			if (request.method === 'POST') {
				const address = addressOf(request, trustProxy);
				if (limiter.blocked(address)) return json(429, { error: 'Zu viele Versuche.' });
				const given = request.headers.authorization?.replace(/^Bearer /, '') ?? '';
				if (!sameSecret(given, secret)) {
					limiter.fail(address);
					return json(401, { error: 'Falsches Passwort.' });
				}

				const bytes = await body(request);
				try {
					if (pathname === '/api/spiele') {
						const { manifest } = library.install(bytes).package;
						changed();
						return json(200, { id: manifest.id, name: manifest.name, version: manifest.version });
					}
					if (pathname === '/api/bilder') return json(200, { path: library.saveUpload(bytes) });
				} catch (error) {
					return json(400, { error: (error as Error).message });
				}
			}

			if (request.method === 'GET') {
				if (pathname === '/api/hallo') {
					const { fairplay, gamemaster } = show.view('stage', null);
					return json(200, {
						protocol: PROTOCOL_VERSION,
						minProtocol: MIN_PROTOCOL_VERSION,
						fairplay,
						gamemaster: gamemaster.name,
					});
				}

				const [, area, id = '', ...rest] = pathname.split('/').map(decodeURIComponent);
				const file =
					area === 'spiele'
						? library.publicFile(id, rest.join('/'))
						: area === 'geheim'
							? show.secretFile(id)
							: area === 'bilder'
								? library.readUpload(id)
								: undefined;

				if (file) {
					const extension = rest.at(-1)?.split('.').at(-1) ?? '';
					response.setHeader(
						'Cache-Control',
						area === 'geheim' ? 'no-store' : 'public, max-age=31536000, immutable',
					);
					return send(
						200,
						file,
						TYPES[extension] ??
							imageType(file) ??
							(file[0] === 0x3c ? TYPES.svg : 'application/octet-stream'),
					);
				}
			}

			json(404, { error: 'Nicht gefunden.' });
		} catch (error) {
			console.error('Anfrage fehlgeschlagen:', error);
			if (!response.headersSent) json(500, { error: 'Fehler im Server.' });
		}
	};
}
