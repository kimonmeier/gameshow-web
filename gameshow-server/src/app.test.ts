import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
	ClientToServerEvents,
	Handshake,
	Reply,
	ServerToClientEvents,
	ShowView,
	Welcome,
} from 'gameshow-lib/protocol';
import type { GameInfo } from 'gameshow-sdk';
import { createPackage } from 'gameshow-sdk/package';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startServer } from './app';

type Client = Socket<ServerToClientEvents, ClientToServerEvents> & {
	view: ShowView;
	welcome: Welcome;
};
const SECRET = 'geheimes-passwort';

const serverCode = (answer = 'Lösung') => `
module.exports.default = {
	apiVersion: 1, teamSizes: [1, 2], settings: [],
	messages: {
		CLICK: { from: 'control', schema: { safeParse: (data) => ({ success: true, data }) } },
		NEXT: { from: 'gamemaster', schema: { safeParse: (data) => ({ success: true, data }) } },
	},
	create(ctx, _, saved) {
		let clicks = saved?.clicks ?? 0;
		const picture = ctx.secretAsset('bild.svg');
		ctx.turn.give();
		return {
			onMessage(type, data) {
				if (type === 'NEXT') ctx.buzzer.open(() => {});
				if (type === 'CLICK') { if (data === 'kaputt') throw new Error('Absicht'); clicks += 1; }
			},
			view: ({ role }) => ({ clicks, picture, ...(role === 'gamemaster' && { answer: '${answer}' }) }),
			save: () => ({ clicks }),
		};
	},
};`;
const text = (value: string) => new TextEncoder().encode(value);

function gamePackage(key: KeyObject, change: Partial<GameInfo> = {}, code = serverCode()) {
	const info: GameInfo = {
		id: 'klick',
		name: 'Klick',
		version: '1.0.0',
		description: '',
		apiVersion: 1,
		...change,
	};
	return createPackage(
		info,
		{
			'server.js': text(code),
			'client.js': text('export default {}'),
			'regeln.md': text('Klick.'),
			'secret/bild.svg': text('<svg xmlns="http://www.w3.org/2000/svg"/>'),
			'assets/ton.mp3': text('ton'),
		},
		key,
	);
}

describe('Server über echte Verbindungen', () => {
	const keys = generateKeyPairSync('ed25519');
	let folder: string;
	let server: Awaited<ReturnType<typeof startServer>>;
	let url: string;
	let clients: Client[] = [];

	const start = async (port = 0) => {
		server = await startServer({
			port,
			host: '127.0.0.1',
			data: join(folder, 'data'),
			games: join(folder, 'games'),
			secret: SECRET,
			trustedKeys: [keys.publicKey],
		});
		url = `http://127.0.0.1:${server.port}`;
	};

	beforeEach(async () => {
		folder = mkdtempSync(join(tmpdir(), 'gameshow-'));
		await start();
		server.library.install(gamePackage(keys.privateKey));
	});
	afterEach(async () => {
		clients.forEach((client) => client.close());
		clients = [];
		await server.stop();
		rmSync(folder, { recursive: true, force: true });
		vi.restoreAllMocks();
	});

	function connect(auth: Partial<Handshake>, reconnection = false): Promise<Client> {
		return new Promise((resolve, reject) => {
			const client = io(url, {
				auth: { protocol: 1, ...auth },
				transports: ['websocket'],
				forceNew: true,
				reconnection,
				reconnectionDelay: 50,
			}) as unknown as Client;
			clients.push(client);
			client.on('welcome', (welcome) => (client.welcome = welcome));
			client.on('view', (view) => {
				client.view = view;
				resolve(client);
			});
			client.on('probe', (answer) => answer());
			client.on('connect_error', (error) => reject(error));
		});
	}
	const player = (name: string) =>
		connect({ role: 'player', secret: server.show.joinCode, name, consent: true });
	const gamemaster = () => connect({ role: 'gamemaster', secret: SECRET });
	const desk = (gm: Client, action: Parameters<ClientToServerEvents['desk']>[0]) =>
		new Promise<Reply>((resolve) => gm.emit('desk', action, resolve));
	const until = (check: () => unknown) =>
		vi.waitFor(() => expect(check()).toBeTruthy(), { timeout: 3_000, interval: 10 });

	async function running() {
		const gm = await gamemaster();
		const a = await player('Anna');
		const b = await player('Ben');
		await desk(gm, { do: 'startShow' });
		await desk(gm, { do: 'prepare', game: 'klick' });
		expect(await desk(gm, { do: 'startGame', force: true })).toEqual({ ok: true });
		await until(() => a.view.game?.view && a.view.turn === a.welcome.me);
		return { gm, a, b };
	}
	const clicks = (client: Client) => (client.view.game?.view as any)?.clicks;

	it('spricht nur über WebSocket, nie über wiederholte Anfragen', async () => {
		const polling = await fetch(`${url}/socket.io/?EIO=4&transport=polling`);
		expect(polling.status).toBe(400);
		const gm = await gamemaster();
		expect((gm as unknown as Socket).io.engine.transport.name).toBe('websocket');
	});

	it('lehnt falsche Codes, fehlende Zustimmung und alte Apps ab', async () => {
		const { joinCode } = server.show;
		const cases: [Partial<Handshake>, string][] = [
			[{ role: 'gamemaster', secret: 'falsch' }, 'WRONG_SECRET'],
			[{ role: 'stage', secret: joinCode }, 'WRONG_SECRET'],
			[{ role: 'player', secret: joinCode, consent: true }, 'NAME_MISSING'],
			[{ role: 'player', secret: joinCode, name: 'X' }, 'CONSENT_MISSING'],
			[{ role: 'player', token: 'erfunden' }, 'SEAT_GONE'],
			[{ role: 'player', secret: joinCode, protocol: 0 }, 'UPDATE_REQUIRED'],
		];
		for (const [auth, code] of cases) await expect(connect(auth)).rejects.toThrow(code);
	});

	it('sperrt nach zehn falschen Passwörtern', async () => {
		for (let i = 0; i < 10; i++) {
			await expect(connect({ role: 'gamemaster', secret: `${i}` })).rejects.toThrow('WRONG');
		}
		await expect(gamemaster()).rejects.toThrow('TOO_MANY_ATTEMPTS');
	});

	it('lässt jemanden nach einem Kabelbruch weiterspielen', async () => {
		const { gm, a } = await running();
		a.emit('game', 'CLICK', null);
		await until(() => clicks(gm) === 1);
		const { token, me } = a.welcome;
		a.io.engine.close();
		await until(() => gm.view.people.some((person) => !person.connected));

		const back = await connect({ role: 'player', token: token! });
		expect(back.welcome.me).toBe(me);
		expect(clicks(back)).toBe(1);
		back.emit('game', 'CLICK', null);
		await until(() => clicks(gm) === 2);
	});

	it('übergibt den Platz auch, wenn die alte Verbindung noch zu leben scheint', async () => {
		const { gm, a } = await running();
		const reasons: string[] = [];
		a.on('dismissed', (reason) => reasons.push(reason));
		const back = await connect({ role: 'player', token: a.welcome.token! });
		await until(() => reasons.length);
		expect(reasons).toEqual(['elsewhere']);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(gm.view.people.every((person) => person.connected)).toBe(true);
		back.emit('game', 'CLICK', null);
		await until(() => clicks(gm) === 1);
	});

	it('übersteht kaputte Nachrichten und Fehler im Spiel', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { gm, a } = await running();
		(a as any).emit('report', { kind: 'gibtsnicht' });
		(a as any).emit('ready', 5);
		(gm as any).emit('desk', { do: 'kick' });
		(gm as any).emit('loadSettings');
		(a as any).emit('desk', { do: 'resetShow' }, () => {});
		a.emit('game', 'CLICK', 'kaputt');
		await until(() => gm.view.desk?.fault === 'Absicht');
		await desk(gm, { do: 'clock', paused: false });
		a.emit('game', 'CLICK', null);
		await until(() => clicks(gm) === 1);
	});

	it('macht nach einem Neustart mitten im Spiel weiter', async () => {
		const { a } = await running();
		a.emit('game', 'CLICK', null);
		await until(() => clicks(a) === 1);
		const { token } = a.welcome;
		const { port } = server;
		await server.stop();
		await start(port);

		const [gm, back] = [await gamemaster(), await connect({ role: 'player', token: token! })];
		expect(back.view).toMatchObject({ phase: 'game', paused: true });
		await desk(gm, { do: 'clock', paused: false });
		await until(() => !back.view.paused);
		back.emit('game', 'CLICK', null);
		await until(() => clicks(gm) === 2);
	});

	it('gibt Serverteil und Lösungen nie heraus', async () => {
		const { gm, a } = await running();
		const { hash } = a.view.game!;
		const get = async (path: string) => (await fetch(`${url}${path}`)).status;
		expect(await get(`/spiele/${hash}/client.js`)).toBe(200);
		expect(await get(`/spiele/${hash}/assets/ton.mp3`)).toBe(200);
		for (const path of ['server.js', 'secret/bild.svg', 'assets/..%2Fserver.js', 'x']) {
			expect(await get(`/spiele/${hash}/${path}`)).toBe(404);
		}
		expect(JSON.stringify(a.view)).not.toContain('Lösung');
		expect((gm.view.game!.view as any).answer).toBe('Lösung');
	});

	it('gibt geheime Bilder nur unter ihrer Zufallsadresse und nur während des Spiels', async () => {
		const { gm, a } = await running();
		const { picture } = a.view.game!.view as any;
		const response = await fetch(url + picture);
		expect(response.headers.get('content-type')).toBe('image/svg+xml');
		await desk(gm, { do: 'abortGame' });
		expect((await fetch(url + picture)).status).toBe(404);
	});

	describe('Spielbibliothek', () => {
		const upload = async (bytes: Uint8Array, secret = SECRET) => {
			const response = await fetch(`${url}/api/spiele`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${secret}` },
				body: bytes as BodyInit,
			});
			return { status: response.status, ...((await response.json()) as { error?: string }) };
		};

		it('installiert ein neues Spiel für alle verbundenen Apps', async () => {
			const a = await player('Anna');
			const bytes = gamePackage(keys.privateKey, { id: 'neu', name: 'Neu' });
			expect(await upload(bytes)).toMatchObject({ status: 200 });
			await until(() => a.view.packages.some(({ id }) => id === 'neu'));
			expect(readdirSync(join(folder, 'data', 'spiele'))).toContain('neu-1.0.0.gsgame');
		});

		it('lehnt fremde Schlüssel, falsches Passwort, Müll und ältere Versionen ab', async () => {
			const stranger = generateKeyPairSync('ed25519').privateKey;
			expect((await upload(gamePackage(stranger))).error).toMatch(/Signatur/);
			expect((await upload(gamePackage(keys.privateKey), 'falsch')).status).toBe(401);
			expect((await upload(text('kein Paket'))).status).toBe(400);
			await upload(gamePackage(keys.privateKey, { version: '1.10.0' }));
			expect((await upload(gamePackage(keys.privateKey, { version: '1.9.0' }))).error).toMatch(
				/neuer/,
			);
			expect(
				(await upload(gamePackage(keys.privateKey, { version: '1.10.0' }, serverCode('X')))).error,
			).toMatch(/anderem Inhalt/);
		});

		it('nimmt als Bild nur Bilder', async () => {
			const send = (bytes: Uint8Array) =>
				fetch(`${url}/api/bilder`, {
					method: 'POST',
					headers: { Authorization: `Bearer ${SECRET}` },
					body: bytes as BodyInit,
				});
			expect((await send(text('<svg onload="x"/>'))).status).toBe(400);
			const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]);
			const { path } = (await (await send(png)).json()) as { path: string };
			const response = await fetch(`${url}/bilder/${path.slice(7)}`);
			expect(response.headers.get('content-type')).toBe('image/png');
		});
	});

	it('hebt einen unlesbaren Spielstand auf, statt nicht zu starten', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await server.stop();
		writeFileSync(join(folder, 'data', 'show.json'), '{kaputt');
		await start();
		expect(readdirSync(join(folder, 'data'))).toContain('show.json.defekt');
	});
});
