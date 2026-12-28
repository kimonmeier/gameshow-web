import { AppServer, AppSocket } from './App';
import { INVALID_SECRET_CODE } from 'gameshow-lib/AuthCodes';

export type SocketRole = 'gamemaster' | 'player';

/** Room every authenticated gamemaster socket joins. */
export const GAMEMASTER_ROOM = 'gameMaster';

/**
 * Shared secret the gamemaster client must present at handshake.
 *
 * Set GAMEMASTER_SECRET in the environment before going live. Without it the
 * server generates a throwaway secret and prints it, so a forgotten variable
 * fails loudly at startup instead of silently letting every viewer run the show.
 */
export function resolveGamemasterSecret(): string {
	const fromEnv = process.env.GAMEMASTER_SECRET?.trim();

	if (fromEnv) {
		return fromEnv;
	}

	const generated = Math.random().toString(36).slice(2, 10);
	console.warn(
		'\n' +
			'  GAMEMASTER_SECRET is not set.\n' +
			`  Using a temporary secret for this run: ${generated}\n` +
			'  Set GAMEMASTER_SECRET in the environment before a live show.\n',
	);

	return generated;
}

/**
 * Constant-time-ish comparison. Not a defence against a determined attacker
 * with timing access, but it avoids the trivial early-exit leak.
 */
function secretsMatch(provided: string, expected: string): boolean {
	if (provided.length !== expected.length) {
		return false;
	}

	let mismatch = 0;
	for (let i = 0; i < provided.length; i++) {
		mismatch |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
	}

	return mismatch === 0;
}

/**
 * Stamps every incoming socket with a role, based on the secret it presented
 * in the handshake. Sockets that present nothing are ordinary players.
 */
export function installAuthentication(server: AppServer, expectedSecret: string): void {
	server.use((socket, next) => {
		const provided = socket.handshake.auth?.gamemasterSecret;

		if (typeof provided === 'string' && provided.length > 0) {
			if (!secretsMatch(provided, expectedSecret)) {
				const refusal = new Error('Invalid gamemaster secret');
				// socket.io forwards `data` to the client's connect_error handler,
				// so the UI can distinguish this from a transport failure.
				(refusal as Error & { data?: unknown }).data = { code: INVALID_SECRET_CODE };
				next(refusal);
				return;
			}

			socket.data.role = 'gamemaster';
			next();
			return;
		}

		socket.data.role = 'player';
		next();
	});
}

export function isGamemaster(socket: AppSocket): boolean {
	return socket.data.role === 'gamemaster';
}

/**
 * Wraps a handler so it only runs for gamemaster sockets.
 *
 * Anything that changes the state of the show - points, screens, starting a
 * game, locking the buzzer - must go through this. Without it any connected
 * viewer can drive the show from their browser console.
 */
export function gamemasterOnly<TArgs extends unknown[]>(
	socket: AppSocket,
	event: string,
	handler: (...args: TArgs) => void,
): (...args: TArgs) => void {
	return (...args: TArgs) => {
		if (!isGamemaster(socket)) {
			console.warn(`Rejected "${event}" from a non-gamemaster socket (${socket.id})`);
			return;
		}

		handler(...args);
	};
}
