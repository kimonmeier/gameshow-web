import { goto, invalidateAll } from '$app/navigation';
import { currentPlayer, enemyPlayer, gamePoints, player } from '$stores/gamemaster/PlayerStore';
import type { BasicGameManager } from '$services/games/BaiscGameManager';
import { ShowEventHandler } from '$services/show/ShowEventHandler';
import { get } from 'svelte/store';
import { currentPlayerId, isGamemaster } from '$stores/CredentialStore';
import { currentGameState, gameWinner, gameshowStarted, maxPointsToWin } from '$stores/GameStore';
import type { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import type { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';
import { io, type Socket } from 'socket.io-client';
import type { GameId } from 'gameshow-lib/OpaqueTypes';
import { gameModules } from '$games/registry';
import { INVALID_SECRET_CODE } from 'gameshow-lib/AuthCodes';
import { eventLog, expertMode } from '$stores/ExpertStore';
import { connectionLost } from '$stores/ConnectionStore';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import type { ShowSnapshot } from 'gameshow-lib/models/ShowSnapshot';
import { controls } from '$stores/gamemaster/PlayerStore';
import { isBuzzerLocked } from '$stores/BuzzerStore';
import { gameMasterStreamerName, gamemasterCamLink } from '$stores/GameStore';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Why a connection attempt failed, so the UI can say something useful. */
export type ConnectFailure = {
	reason: 'invalid-secret' | 'unreachable';
	message: string;
};

export default class App {
	private static instance: App;

	public static getInstance(): App {
		if (App.instance == undefined) {
			App.instance = new App();
		}

		return App.instance;
	}

	private client: AppSocket | undefined;
	/** Released on teardown; otherwise every retry adds another subscription. */
	private unsubscribeExpertMode: (() => void) | undefined;
	private showHandler!: ShowEventHandler;
	/** One manager per registered game module, keyed by module id. */
	private gameManagers: Map<GameId, BasicGameManager> = new Map();
	/** Set when the socket failed to connect, with why. */
	private lastConnectError: ConnectFailure | undefined;

	/** Key the rejoin token is parked under so a refresh keeps the seat. */
	private static readonly REJOIN_STORAGE_KEY = 'gameshow.rejoinToken';

	private constructor() {
		App.instance = this;
	}

	/** Remember the token the server issued, for reconnecting after a drop. */
	public rememberRejoinToken(token: string): void {
		sessionStorage.setItem(App.REJOIN_STORAGE_KEY, token);
	}

	public get rejoinToken(): string | null {
		return sessionStorage.getItem(App.REJOIN_STORAGE_KEY);
	}

	public forgetRejoinToken(): void {
		sessionStorage.removeItem(App.REJOIN_STORAGE_KEY);
	}

	/**
	 * Applies a full state snapshot from the server.
	 *
	 * Replaces the old approach of replaying every past event at a joining
	 * client, which re-fired every sound and screen transition of the show.
	 */
	private applySnapshot(snapshot: ShowSnapshot): void {
		player.replaceAll(
			snapshot.players.map((entry) => ({
				id: entry.id,
				name: entry.name,
				link: entry.link,
				colorIndex: entry.colorIndex
			}))
		);

		snapshot.players.forEach((entry) =>
			gamePoints.updatePoints(entry.id, entry.showPoints, entry.gamePoints)
		);

		controls.reset();
		snapshot.controlHolders.forEach((id) => controls.giveControl(id));

		isBuzzerLocked.set(snapshot.buzzerLocked);
		maxPointsToWin.set(snapshot.pointsNeededToWin);
		gameshowStarted.set(snapshot.showStarted);

		// A client that joins or reconnects mid-show never sees SHOW_STARTED, so
		// the two player slots have to be filled from the snapshot as well.
		if (snapshot.showStarted) {
			this.assignPlayerSlots();
		}

		// The snapshot is authoritative in both directions: a client holding a
		// stale board must drop it when the server says no game is running,
		// otherwise a server restart leaves an un-clickable board on screen.
		if (snapshot.runningGameId) {
			currentGameState.showGameImmediately(snapshot.runningGameId as GameId);
		} else if (get(currentGameState).type === ShowScreen.INGAME) {
			currentGameState.stopGame();
		}

		if (snapshot.streamerName != null) {
			gameMasterStreamerName.set(snapshot.streamerName);
		}
		gamemasterCamLink.set(snapshot.gamemasterCamLink);

		// Each game restores only its own slice.
		for (const module of gameModules) {
			const slice = snapshot.games[module.id];
			const manager = this.gameManagers.get(module.id);

			if (slice !== undefined && manager?.applySnapshot) {
				manager.applySnapshot(slice);
			}
		}
	}

	/**
	 * Opens the socket.
	 *
	 * @param options.gamemasterSecret Presented at handshake. The server grants
	 * show-control rights only to sockets that supply the right one, so the
	 * gamemaster panel must pass it here and players must not.
	 */
	public startApp(options: { gamemasterSecret?: string } = {}): void {
		this.lastConnectError = undefined;

		// A retry after a failed login must not leave the previous socket alive,
		// or both would keep handling events.
		this.teardown();

		const socket: AppSocket = io({
			autoConnect: true,
			reconnection: true,
			reconnectionAttempts: 10000,
			auth: options.gamemasterSecret ? { gamemasterSecret: options.gamemasterSecret } : undefined
		});

		this.client = socket;
		this.showHandler = new ShowEventHandler(socket);

		// Managers come from the registry - this file never names a game.
		this.gameManagers = new Map(
			gameModules.map((module) => [module.id, module.createManager(socket)])
		);

		this.registerHandlers(socket);
		this.installEventLog(socket);

		socket.open();
	}

	public get connectError(): ConnectFailure | undefined {
		return this.lastConnectError;
	}

	/**
	 * Mirrors socket traffic into the expert event log.
	 *
	 * Only records while expert mode is on, so a normal show pays nothing for it.
	 */
	private installEventLog(socket: AppSocket): void {
		let recording = false;
		this.unsubscribeExpertMode = expertMode.subscribe((on) => (recording = on));

		socket.onAny((event: string, ...args: unknown[]) => {
			if (recording) {
				eventLog.record('in', event, args);
			}
		});

		type LooseEmit = (event: string, ...args: unknown[]) => unknown;
		const originalEmit = socket.emit.bind(socket) as unknown as LooseEmit;

		(socket as unknown as { emit: LooseEmit }).emit = (event: string, ...args: unknown[]) => {
			if (recording) {
				eventLog.record('out', event, args);
			}
			return originalEmit(event, ...args);
		};
	}

	/** Emit an arbitrary event. Expert override - deliberately untyped. */
	public sendRaw(event: string, args: unknown[]): void {
		(this.requireSocket().emit as (ev: string, ...rest: unknown[]) => unknown)(event, ...args);
	}

	public stopApp(): void {
		this.teardown();
		connectionLost.set(false);

		// Send the gamemaster back to their own login, not the player one - the
		// stored secret there reconnects them automatically after a hiccup.
		const destination = get(isGamemaster) ? '/gamemaster' : '/';

		invalidateAll().then(() => {
			goto(destination);
		});
	}

	private registerHandlers(socket: AppSocket) {
		socket.io.on('reconnect_failed', () => {
			// socket.io has exhausted its attempts; now it really is over.
			console.error('Reconnect attempts exhausted');
			this.stopApp();
		});

		socket
			.on('connect_error', (error) => {
				// A rejected handshake is terminal: socket.io will not retry a
				// middleware rejection, so surface it instead of spinning.
				const code = (error as Error & { data?: { code?: string } }).data?.code;

				this.lastConnectError = {
					reason: code === INVALID_SECRET_CODE ? 'invalid-secret' : 'unreachable',
					message: error.message
				};

				console.error('Connection failed:', error.message);
			})
			.on('disconnect', (reason) => {
				// socket.io fires this for every transport hiccup and then
				// reconnects by itself. Tearing down here would cancel that
				// reconnect and strand the player on the login screen, which
				// defeats the rejoin token and the server's grace period.
				if (reason === 'io server disconnect' || reason === 'io client disconnect') {
					this.stopApp();
					return;
				}

				console.warn(`Connection lost (${reason}); waiting for reconnect`);
				connectionLost.set(true);
			})
			.on('connect', () => {
				connectionLost.set(false);
			})
			.on('PLAYER_JOINED', (playerId, name, link, colorIndex) => {
				player.addPlayer({
					id: playerId,
					link: link,
					name: name,
					colorIndex
				});
			})
			.on('PLAYER_LEFT', (playerId) => {
				player.removePlayer(playerId);
			})
			.on('STATE_SYNC', (snapshot) => {
				this.applySnapshot(snapshot);
			})
			.on('SHOW_STARTED', (pointsNeededToWin) => {
				maxPointsToWin.set(pointsNeededToWin);
				this.assignPlayerSlots();
				gameshowStarted.set(true);

				if (!get(isGamemaster)) {
					goto('/play');
				}
			})
			.on('CHANGE_SCREEN', (screen) => {
				// Expert override from the gamemaster: jump straight to a screen.
				switch (screen) {
					case ShowScreen.PAUSE:
						currentGameState.stopGame();
						break;
					case ShowScreen.SHOW_POINTS:
						currentGameState.showScoreboard();
						break;
					case ShowScreen.WINNER_SCREEN:
						currentGameState.endShowWithWinner(get(gameWinner) ?? '');
						break;
					default:
						break;
				}
			})
			.on('GAME_SCREEN_STARTED', (gameId, gameNumber, immediate) => {
				// Strictly true: see the contract note about the recovery offset.
				if (immediate === true) {
					currentGameState.showGameImmediately(gameId as GameId);
				} else {
					// The number comes from the server; a local counter would drift
					// from it as soon as this client reconnected mid-show.
					currentGameState.startGame(gameId as GameId, gameNumber);
				}
			})
			.on('PLAYER_WON_CURRENT_GAME', (playerId) => {
				currentGameState.stopGameWithWinner(playerId);
			})
			.on('GAME_ENDED_IN_DRAW', () => {
				currentGameState.stopGame();
			})
			.on('SHOW_WON', (playerId) => {
				currentGameState.endShowWithWinner(playerId);
			});

		this.showHandler.registerEvents();

		for (const manager of this.gameManagers.values()) {
			manager.registerEvents();
		}
	}

	/**
	 * Decides which player occupies each side of the stage.
	 *
	 * A player sees themselves on the left and their opponent on the right; the
	 * public screen just takes the roster in order.
	 */
	private assignPlayerSlots(): void {
		const players = get(player);
		const currentId = get(currentPlayerId);

		if (currentId && players.some((x) => x.id == currentId)) {
			currentPlayer.set(players.find((x) => x.id == currentId)!);
			enemyPlayer.set(players.find((x) => x.id != currentId));
		} else {
			// Public screen and gamemaster: show both players side by side.
			currentPlayer.set(players.at(0)!);
			enemyPlayer.set(players.at(1));
		}
	}

	/**
	 * The live manager for one game, so its components can call game-specific
	 * methods instead of emitting raw socket events from the markup.
	 */
	public managerFor<T extends BasicGameManager>(game: GameId): T {
		const manager = this.gameManagers.get(game);

		if (!manager) {
			throw new Error(`No client manager registered for game "${game}"`);
		}

		return manager as T;
	}

	/** Ask the server to start a game, using that game's gamemaster settings. */
	public startGame(game: GameId): void {
		const manager = this.gameManagers.get(game);

		if (!manager) {
			throw new Error(`No client manager registered for game "${game}"`);
		}

		// The screen change comes back from the server, carrying the game number.
		manager.startGameAsGamemaster();
	}

	public get isConnected(): boolean {
		return this.client?.connected ?? false;
	}

	/**
	 * The live socket, or undefined before startApp has run.
	 *
	 * Typed honestly: pretending this is always present hid a crash on the
	 * login page, where nothing is connected yet.
	 */
	public get Socket(): AppSocket | undefined {
		return this.client;
	}

	/**
	 * The socket, asserting it exists. For call sites that only run once
	 * connected, where a missing socket is a genuine programming error.
	 */
	public requireSocket(): AppSocket {
		if (!this.client) {
			throw new Error('Not connected: startApp() has not run yet');
		}

		return this.client;
	}

	/** Closes the socket without navigating. Used on page unload. */
	public closeConnection(): void {
		this.teardown();
	}

	/** Closes the socket and drops anything hanging off it. */
	private teardown(): void {
		this.unsubscribeExpertMode?.();
		this.unsubscribeExpertMode = undefined;

		if (this.client) {
			this.client.removeAllListeners();
			this.client.close();
			this.client = undefined;
		}
	}
}
