import { randomUUID } from 'node:crypto';
import { app, net } from 'electron';

declare const __SENTRY_DSN__: string;

/** Schwärzt Ordner mit Benutzernamen, Adressen und Codes in Links. */
export const redact = (text: string) =>
	text
		.replace(/([A-Z]:[\\/]+Users[\\/]+|\/(?:Users|home)\/)[^\\/\s]+/gi, '$1…')
		.replace(/(https?|wss?):\/\/[^\s)]+/gi, '$1://…');

/**
 * Fehlerberichte an ein eigenes Sentry-Projekt, nur wenn beim Bauen SENTRY_DSN
 * gesetzt war. Ohne Namen, Adressen oder Inhalte der Show.
 */
export function reportError(error: Error): void {
	console.error(error);
	if (typeof __SENTRY_DSN__ === 'undefined' || !__SENTRY_DSN__) return;

	const dsn = new URL(__SENTRY_DSN__);
	const id = randomUUID().replaceAll('-', '');
	const event = {
		event_id: id,
		timestamp: Date.now() / 1000,
		platform: 'node',
		level: 'error',
		release: `gameshow@${app.getVersion()}`,
		exception: { values: [{ type: error.name, value: redact(error.message) }] },
		extra: { stack: redact(error.stack ?? '') },
	};
	const lines = [{ event_id: id }, { type: 'event' }, event].map((line) => JSON.stringify(line));

	void net
		.fetch(`${dsn.protocol}//${dsn.host}/api${dsn.pathname}/envelope/`, {
			method: 'POST',
			headers: { 'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${dsn.username}` },
			body: lines.join('\n'),
		})
		.catch(() => undefined);
}

export function startErrorReports(): void {
	process.on('uncaughtException', reportError);
	process.on('unhandledRejection', (reason) =>
		reportError(reason instanceof Error ? reason : new Error(String(reason))),
	);
}
