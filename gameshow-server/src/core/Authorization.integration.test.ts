import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Server } from 'socket.io';
import { io as ioClient, Socket as ClientSocket } from 'socket.io-client';
import { createServer, Server as HttpServer } from 'http';
import { AddressInfo } from 'net';
import { AppServer } from './App';
import { GAMEMASTER_ROOM, installAuthentication, isGamemaster } from './Authorization';

const SECRET = 'integration-test-secret';

/**
 * Exercises the real socket.io middleware over a real TCP connection, which
 * the unit tests deliberately skip.
 */
describe('gamemaster handshake (integration)', () => {
	let httpServer: HttpServer;
	let server: AppServer;
	let port: number;
	const clients: ClientSocket[] = [];

	beforeEach(async () => {
		httpServer = createServer();
		server = new Server(httpServer) as unknown as AppServer;
		installAuthentication(server, SECRET);

		server.on('connect', (socket) => {
			if (isGamemaster(socket)) {
				socket.join(GAMEMASTER_ROOM);
			}
			// Echo the role back so the test can assert what the server decided.
			socket.emit('STREAMER_NAME_SET', socket.data.role);
		});

		await new Promise<void>((resolve) => httpServer.listen(0, resolve));
		port = (httpServer.address() as AddressInfo).port;
	});

	afterEach(async () => {
		clients.forEach((client) => client.close());
		clients.length = 0;
		server.close();
		await new Promise<void>((resolve) => httpServer.close(() => resolve()));
	});

	function connect(auth?: Record<string, unknown>): ClientSocket {
		const client = ioClient(`http://localhost:${port}`, {
			auth,
			reconnection: false,
			transports: ['websocket'],
		});
		clients.push(client);
		return client;
	}

	/** Resolves with the role the server assigned, or rejects on refusal. */
	function roleOf(client: ClientSocket): Promise<string> {
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('timed out')), 5_000);
			client.on('STREAMER_NAME_SET', (role: string) => {
				clearTimeout(timer);
				resolve(role);
			});
			client.on('connect_error', (error) => {
				clearTimeout(timer);
				reject(error);
			});
		});
	}

	it('accepts a socket presenting the right secret as gamemaster', async () => {
		const client = connect({ gamemasterSecret: SECRET });

		await expect(roleOf(client)).resolves.toBe('gamemaster');
	});

	it('accepts a socket presenting nothing as a player', async () => {
		const client = connect();

		await expect(roleOf(client)).resolves.toBe('player');
	});

	it('refuses the connection outright when the secret is wrong', async () => {
		const client = connect({ gamemasterSecret: 'not-the-secret' });

		await expect(roleOf(client)).rejects.toThrow(/invalid gamemaster secret/i);
	});

	it('refuses a secret of the right length but wrong content', async () => {
		const client = connect({ gamemasterSecret: 'x'.repeat(SECRET.length) });

		await expect(roleOf(client)).rejects.toThrow(/invalid gamemaster secret/i);
	});

	it('puts only the gamemaster in the gamemaster room', async () => {
		const gm = connect({ gamemasterSecret: SECRET });
		const player = connect();

		await Promise.all([roleOf(gm), roleOf(player)]);

		const room = await server.in(GAMEMASTER_ROOM).fetchSockets();
		expect(room).toHaveLength(1);
		expect(room[0].data.role).toBe('gamemaster');
	});
});
