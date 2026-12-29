import type { KeyObject } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import {
	DeskAction,
	MIN_PROTOCOL_VERSION,
	ValueChange,
	Report,
	type ClientToServerEvents,
	type Handshake,
	type Refusal,
	type Reply,
	type Role,
	type ServerToClientEvents,
	type SoundName,
} from 'gameshow-lib/protocol';
import type { PlayerId } from 'gameshow-sdk';
import { Server, type Socket } from 'socket.io';
import { ShowClock } from './core/Clock';
import { median } from './core/buzzer';
import { readJson, writeFileSafely } from './core/json-file';
import { Library } from './core/library';
import { Limiter } from './core/limiter';
import { Refused } from './core/refused';
import { Show } from './core/show';
import { addressOf, createHttpHandler, sameSecret } from './http';

interface SocketData {
	role: Role;
	player: PlayerId | null;
	/** Nur beim ersten Beitritt oder der Rückkehr gesetzt. */
	token: string | null;
}
type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export interface ServerOptions {
	port: number;
	/** Nur dieser Rechner (`127.0.0.1`) oder das ganze Netz. */
	host?: string;
	/** Ordner für Spielstand, Einstellungen, Bilder und hochgeladene Spiele. */
	data: string;
	/** Ordner mit den mitgelieferten Spielen. */
	games: string;
	secret: string;
	stageKey?: string;
	trustedKeys: KeyObject[];
	trustProxy?: boolean;
}

const PROBE_MS = 2_000;
const SAVE_DELAY_MS = 150;

export async function startServer(options: ServerOptions) {
	const statePath = join(options.data, 'show.json');
	const library = new Library(options.games, options.data, options.trustedKeys);
	library.ensureFolders();

	const clock = new ShowClock();
	const limiter = new Limiter();
	const seats = new Map<PlayerId, AppSocket>();
	/** Was jede Verbindung zuletzt bekommen hat, damit nichts doppelt geht. */
	const sent = new WeakMap<AppSocket, string>();
	let gamemasters = 0;
	let publishing: NodeJS.Immediate | null = null;
	let saving: NodeJS.Timeout | null = null;

	const show = new Show(library, clock, {
		changed: () => changed(),
		sound: (name) => sound(name),
		dismiss: (player, reason) => {
			const socket = seats.get(player);
			seats.delete(player);
			socket?.emit('dismissed', reason);
			socket?.disconnect(true);
		},
	});
	show.restore(readJson(statePath));
	if (options.stageKey) show.stageKey = options.stageKey;

	const http = createServer(
		createHttpHandler({
			show,
			library,
			limiter,
			secret: options.secret,
			trustProxy: options.trustProxy ?? false,
			changed: () => changed(),
		}),
	);
	const io = new Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>(http, {
		cors: { origin: true },
		transports: ['websocket'],
		serveClient: false,
		// Ein gezogenes Kabel nach höchstens 13 Sekunden bemerken.
		pingInterval: 8_000,
		pingTimeout: 5_000,
	});

	const sound = (name: SoundName) => void io.emit('sound', name);

	function publish(): void {
		publishing = null;

		for (const socket of io.sockets.sockets.values() as Iterable<AppSocket>) {
			const view = show.view(socket.data.role, socket.data.player);
			const text = JSON.stringify(view);
			if (sent.get(socket) === text) continue;
			sent.set(socket, text);
			socket.emit('view', view);
		}
	}

	const save = () => {
		if (saving) clearTimeout(saving);
		saving = null;
		try {
			writeFileSafely(statePath, JSON.stringify(show.save()));
		} catch (error) {
			console.error('Spielstand nicht gesichert:', error);
		}
	};

	/** Fasst alle Änderungen eines Augenblicks zusammen. */
	function changed(): void {
		publishing ??= setImmediate(publish);
		saving ??= setTimeout(save, SAVE_DELAY_MS);
	}

	io.use((socket, next) => {
		const refuse = (code: Refusal) => {
			next(Object.assign(new Error(code), { data: { code } }));
		};
		const auth = socket.handshake.auth as Partial<Handshake>;
		const address = addressOf(socket.request, options.trustProxy ?? false);

		if (typeof auth.protocol !== 'number' || auth.protocol < MIN_PROTOCOL_VERSION) {
			return refuse('UPDATE_REQUIRED');
		}
		if (limiter.blocked(address)) return refuse('TOO_MANY_ATTEMPTS');

		if (auth.role === 'player' && typeof auth.token === 'string') {
			const person = show.rejoin(auth.token);
			if (!person) return refuse('SEAT_GONE');
			socket.data = { role: 'player', player: person.id, token: person.token };
			return next();
		}

		const given = typeof auth.secret === 'string' ? auth.secret.trim() : '';
		const expected =
			auth.role === 'gamemaster'
				? options.secret
				: auth.role === 'stage'
					? show.stageKey
					: show.joinCode;
		const matches = auth.role === 'player' ? given.toUpperCase() : given;

		if (!sameSecret(matches, expected)) {
			limiter.fail(address);
			return refuse('WRONG_SECRET');
		}
		if (auth.role !== 'player') {
			socket.data = {
				role: auth.role === 'gamemaster' ? 'gamemaster' : 'stage',
				player: null,
				token: null,
			};
			return next();
		}

		if (typeof auth.name !== 'string' || !auth.name.trim()) return refuse('NAME_MISSING');
		if (auth.consent !== true) return refuse('CONSENT_MISSING');

		try {
			const person = show.join(auth.name);
			socket.data = { role: 'player', player: person.id, token: person.token };
			next();
		} catch {
			refuse('SHOW_FULL');
		}
	});

	io.on('connection', (socket: AppSocket) => {
		const { role, player, token } = socket.data;

		/** Eine fehlerhafte Nachricht darf nie den Server beenden. */
		const on = <E extends keyof ClientToServerEvents>(
			event: E,
			handler: (...args: any[]) => void,
		) => {
			socket.on(event, ((...args: unknown[]) => {
				try {
					handler(...args);
				} catch (error) {
					console.error(`Nachricht "${event}" fehlgeschlagen:`, error);
				}
			}) as never);
		};

		if (role === 'player' && player) {
			const previous = seats.get(player);
			seats.set(player, socket);
			// Nach einem Kabelbruch hält der Server die alte Verbindung oft noch für lebendig.
			if (previous) {
				previous.emit('dismissed', 'elsewhere');
				previous.disconnect(true);
			}
		} else if (role === 'gamemaster') {
			gamemasters += 1;
			show.gamemasterOnline(true);
		} else {
			show.stageOnline(true);
		}

		socket.emit('welcome', { me: player, token });
		changed();

		socket.on('disconnect', () => {
			clearInterval(probing);
			if (role === 'player' && player) {
				// Hat jemand den Platz schon übernommen, ist nichts mehr zu tun.
				if (seats.get(player) !== socket) return;
				seats.delete(player);
				show.drop(player);
			} else if (role === 'gamemaster') {
				gamemasters -= 1;
				if (gamemasters === 0) show.gamemasterOnline(false);
			} else show.stageOnline(false);
		});

		const trips: number[] = [];
		const probe = (done?: (ms: number) => void) => {
			const start = performance.now();
			socket.timeout(5_000).emit('probe', (error: Error | null) => {
				if (error || !player) return;
				const ms = performance.now() - start;
				done?.(ms);
				trips.push(ms);
				if (trips.length > 9) trips.shift();
				show.roundTrip(player, ms);
			});
		};
		const probing = setInterval(() => player && probe(), PROBE_MS);
		if (player) probe();

		on('game', (type, payload) => show.message({ role, id: player }, String(type), payload));
		on('ready', (hashes) => {
			const list = Array.isArray(hashes) ? hashes.filter((h) => typeof h === 'string') : [];
			if (role !== 'gamemaster') show.ready(player ?? 'stage', list.slice(0, 200));
		});

		if (player) {
			on('buzz', () => {
				show.buzz(player);
				const usual = median(trips);
				probe((ms) => {
					if (trips.length >= 3 && ms > usual * 2 + 150) show.connectionJump(player);
				});
			});
			on('report', (report) => show.report(player, Report.parse(report)));
			on('leave', () => {
				seats.delete(player);
				show.remove(player);
				socket.disconnect(true);
			});
		}

		if (role !== 'gamemaster') return;

		on('report', (report) => {
			const parsed = Report.parse(report);
			if (parsed.kind === 'camera') show.gamemasterCamera(parsed.status);
		});

		const attempt = (reply: (result: Reply) => void, action: () => void) => {
			try {
				action();
				reply({ ok: true });
			} catch (error) {
				if (!(error instanceof Refused)) console.error(error);
				reply({ ok: false, error: (error as Error).message });
			}
		};
		on('desk', (input, reply: (result: Reply) => void) => {
			const action = DeskAction.safeParse(input);
			if (!action.success) return reply({ ok: false, error: 'Diese Eingabe geht nicht.' });

			attempt(reply, () => show.desk(action.data));
		});
		on('values', (reply) => reply({ groups: show.expert.read(), canUndo: show.expert.canUndo }));
		on('setValues', (input, reply) => {
			const changes = ValueChange.array().max(200).safeParse(input);
			if (!changes.success) return reply({ ok: false, error: 'Diese Eingabe geht nicht.' });
			attempt(reply, () => show.expert.change(changes.data));
		});
		on('undoValues', (reply) => attempt(reply, () => show.expert.undo()));
		on('loadSettings', (game, reply) => reply(library.settings(String(game))));
		on('saveSettings', (game, settings, reply) =>
			reply(library.saveSettings(String(game), settings)),
		);
		on('resetUsed', (game, list, reply) => reply(library.resetUsed(String(game), String(list))));
	});

	await new Promise<void>((resolve, reject) => {
		http.once('error', reject);
		http.listen(options.port, options.host, resolve);
	});

	return {
		show,
		library,
		port: (http.address() as AddressInfo).port,
		/** Lädt Pakete neu, wenn sich beim Entwickeln eines geändert hat. */
		reloadGames: () => {
			library.reload();
			changed();
		},
		stop: async () => {
			save();
			if (publishing) clearImmediate(publishing);
			clock.cancelAll();
			await io.close();
		},
	};
}
