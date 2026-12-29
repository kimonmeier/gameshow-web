import {
	PROTOCOL_VERSION,
	type ClientToServerEvents,
	type DeskAction,
	type Handshake,
	type Refusal,
	type Reply,
	type Report,
	type ServerToClientEvents,
	type ShowView,
} from 'gameshow-lib/protocol';
import { io, type Socket } from 'socket.io-client';
import { play } from './audio.svelte';
import { recall, remember } from './memory';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type Entry = Omit<Handshake, 'protocol'>;
export type Ending = Refusal | 'UNREACHABLE' | 'KICKED' | 'ELSEWHERE';

const CONNECT_TIMEOUT_MS = 10_000;

/** Lesbare Gründe, warum es nicht weitergeht. */
export const REASONS: Record<Ending, string> = {
	UPDATE_REQUIRED: 'Deine App ist zu alt für diesen Server.',
	WRONG_SECRET: 'Der Code stimmt nicht.',
	TOO_MANY_ATTEMPTS: 'Zu viele falsche Versuche. Warte eine Minute.',
	SEAT_GONE: 'Dein Platz ist nicht mehr reserviert. Tritt neu bei.',
	NAME_MISSING: 'Gib deinen Namen ein.',
	CONSENT_MISSING: 'Bestätige zuerst, was die App in dieser Show meldet.',
	SHOW_FULL: 'Die Show ist voll.',
	UNREACHABLE: 'Der Server antwortet nicht. Stimmt die Adresse, und läuft er?',
	KICKED: 'Der Gamemaster hat dich aus der Show entfernt.',
	ELSEWHERE: 'Dein Platz ist jetzt auf einem anderen Gerät offen.',
};

/** Aus «show.example.ch» wird eine vollständige Adresse. */
export function toServerUrl(input: string): string {
	const text = input.trim().replace(/\/+$/, '');
	if (!text) return location.origin;
	if (/^https?:\/\//i.test(text)) return text;
	// Im Heimnetz gibt es kein Zertifikat, im Internet ist es Pflicht.
	const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+(:\d+)?$)/i.test(
		text,
	);
	return `${local ? 'http' : 'https'}://${text}`;
}

/** Verbindung zum Server und der letzte Stand der Show. */
class Session {
	view = $state.raw<ShowView | null>(null);
	/** Wann der Stand ankam, für Uhren. */
	receivedAt = $state(0);
	/** Letztes Urteil, ein neues Objekt pro Mal. Lässt den Rand des Bilds aufleuchten. */
	verdict = $state.raw<{ right: boolean } | null>(null);
	connection = $state<'off' | 'connecting' | 'online' | 'lost'>('off');
	/** Seit wann die Verbindung weg ist. */
	lostSince = $state(0);
	ending = $state<Ending | null>(null);
	server = $state('');
	/** Adressen des eigenen Servers im Heimnetz. */
	localAddresses = $state<string[]>([]);
	/** Passwort des Gamemasters, für Hochladen und Export. */
	secret = '';

	private socket: AppSocket | null = null;
	private token: string | null = null;

	get tokenKey() {
		return `platz.${this.server}`;
	}

	savedToken(server: string): string | null {
		return recall<string | null>(`platz.${server}`, null);
	}

	/** Verbindet und löst auf, sobald der erste Stand da ist. */
	connect(server: string, entry: Entry): Promise<Ending | null> {
		this.close();
		this.server = server;
		this.secret = entry.secret ?? '';
		this.token = entry.token ?? null;
		this.ending = null;
		this.connection = 'connecting';

		return new Promise((resolve) => {
			const socket: AppSocket = io(server, {
				transports: ['websocket'],
				forceNew: true,
				reconnectionDelay: 500,
				reconnectionDelayMax: 3_000,
				// Bei jeder Neuverbindung mit dem Token, das inzwischen gilt.
				auth: (send) =>
					send(
						this.token
							? { protocol: PROTOCOL_VERSION, role: 'player', token: this.token }
							: { protocol: PROTOCOL_VERSION, ...entry },
					),
			});
			this.socket = socket;

			const settle = (ending: Ending | null) => {
				clearTimeout(timer);
				resolve(ending);
			};
			const stop = (ending: Ending) => {
				if (this.socket !== socket) return;
				if (ending === 'SEAT_GONE' || ending === 'KICKED') remember(this.tokenKey, null);
				this.close();
				this.ending = ending;
				settle(ending);
			};
			const timer = setTimeout(() => {
				if (this.connection === 'connecting') stop('UNREACHABLE');
			}, CONNECT_TIMEOUT_MS);

			socket.on('welcome', ({ token }) => {
				this.token = token;
				if (token) remember(this.tokenKey, token);
			});
			socket.on('view', (view) => {
				this.view = view;
				this.receivedAt = performance.now();
				this.connection = 'online';
				settle(null);
			});
			socket.on('sound', (name) => {
				play(name);
				if (name === 'right' || name === 'wrong') this.verdict = { right: name === 'right' };
			});
			socket.on('probe', (answer) => answer());
			socket.on('dismissed', (reason) => stop(reason === 'kicked' ? 'KICKED' : 'ELSEWHERE'));
			socket.on('connect_error', (error) => {
				const code = (error as Error & { data?: { code?: Refusal } }).data?.code;
				if (code) stop(code);
			});
			socket.on('disconnect', (reason) => {
				if (this.socket !== socket || this.connection !== 'online') return;
				this.connection = 'lost';
				this.lostSince = Date.now();
				// Vom Server getrennt verbindet socket.io nicht von selbst neu.
				if (reason === 'io server disconnect') setTimeout(() => socket.connect(), 500);
			});
		});
	}

	retry(): void {
		this.socket?.disconnect().connect();
	}

	/** Verlässt die Show und gibt den Platz frei. */
	leave(): void {
		this.socket?.emit('leave');
		remember(this.tokenKey, null);
		setTimeout(() => this.close(), 100);
	}

	close(): void {
		this.socket?.removeAllListeners();
		this.socket?.close();
		this.socket = null;
		this.view = null;
		this.connection = 'off';
	}

	buzz = () => this.socket?.emit('buzz');
	game = (type: string, payload?: unknown) => this.socket?.emit('game', type, payload);
	report = (report: Report) => this.socket?.emit('report', report);
	ready = (hashes: string[]) => this.socket?.emit('ready', hashes);

	desk(action: DeskAction): Promise<Reply> {
		return new Promise((resolve) => {
			if (!this.socket?.connected) return resolve({ ok: false, error: 'Keine Verbindung.' });
			this.socket.emit('desk', action, resolve);
		});
	}

	/** Für Anfragen mit Antwort, etwa Einstellungen. */
	get wire(): AppSocket {
		return this.socket!;
	}

	/** Lädt eine Datei hoch, nur als Gamemaster. */
	async upload(path: string, content: Blob): Promise<any> {
		const response = await fetch(`${this.server}${path}`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${this.secret}` },
			body: content,
		});
		const result = await response.json().catch(() => ({}));
		if (!response.ok) throw new Error(result.error ?? 'Das Hochladen hat nicht geklappt.');
		return result;
	}
}

export const session = new Session();
