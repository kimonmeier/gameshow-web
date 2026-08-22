import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { AppServer, AppSocket } from './App';
import { HistoryManager } from './HistoryManager';
import { BasicManager } from './BasicManager';
import { Clock } from './Clock';
import { PLAYER_COLOR_COUNT, PlayerColorIndex } from 'gameshow-lib/PlayerColor';

/**
 * How long a disconnected player keeps their seat and their score.
 *
 * A browser hiccup mid-show must not wipe someone's points, so a drop is
 * treated as temporary until this expires.
 */
export const RECONNECT_GRACE_MS = 2 * 60 * 1000;

export interface Player {
	id: PlayerId;
	name: string;
	link: string;
	/** Colour slot this player keeps for the whole show. */
	colorIndex: PlayerColorIndex;
	/** False while the player is dropped but still inside the grace period. */
	connected: boolean;
}

export default class PlayerManager implements BasicManager {
	private readonly connection: AppServer;
	private readonly historyManager: HistoryManager;
	private readonly clock: Clock;

	private players: Map<PlayerId, Player> = new Map();
	private showProgress: Map<PlayerId, number> = new Map();
	private gameProgress: Map<PlayerId, number> = new Map();
	private subGameProgress: Map<PlayerId, number> = new Map();

	/**
	 * Rejoin token -> player id. A returning client presents its token and gets
	 * its seat, name and score back instead of joining as a stranger.
	 */
	private readonly rejoinTokens: Map<string, PlayerId> = new Map();
	private readonly tokenForPlayer: Map<PlayerId, string> = new Map();
	/** Pending eviction timers, so a reconnect can cancel one. */
	private readonly reapers: Map<PlayerId, number> = new Map();

	public constructor(connection: AppServer, historymanager: HistoryManager, clock: Clock) {
		this.connection = connection;
		this.historyManager = historymanager;
		this.clock = clock;
	}

	public registerSocket(socket: AppSocket, uuid: PlayerId): void {
		socket.on('PLAYER_CONNECTING', (name, link, callback) => {
			const player = this.addPlayer(uuid, name, link);
			callback(player.id, this.tokenForPlayer.get(player.id)!);
		});

		socket.on('PLAYER_REJOINING', (token, callback) => {
			const playerId = this.rejoinTokens.get(token);

			if (!playerId || !this.players.has(playerId)) {
				callback(undefined);
				return;
			}

			this.cancelReaper(playerId);

			const player = this.players.get(playerId)!;
			player.connected = true;

			// The returning socket takes over the seat's private room so
			// player-targeted messages reach it.
			socket.data.playerId = playerId;
			socket.join(playerId);

			this.historyManager.SendAndSaveToHistory('PLAYER_RECONNECTED', playerId);

			callback(playerId);
		});
	}

	public unregisterSocket(Socket: AppSocket, uuid: PlayerId): void {
		const player = this.players.get(uuid);

		if (!player) {
			return;
		}

		// Hold the seat: points stay put until the grace period runs out.
		player.connected = false;
		this.historyManager.SendAndSaveToHistory('PLAYER_DISCONNECTED', uuid);

		this.cancelReaper(uuid);
		this.reapers.set(
			uuid,
			this.clock.after(RECONNECT_GRACE_MS, () => this.removePlayerForGood(uuid)),
		);
	}

	private cancelReaper(playerId: PlayerId): void {
		const handle = this.reapers.get(playerId);

		if (handle != undefined) {
			this.clock.cancel(handle);
			this.reapers.delete(playerId);
		}
	}

	private removePlayerForGood(playerId: PlayerId): void {
		this.reapers.delete(playerId);

		if (this.players.get(playerId)?.connected) {
			return;
		}

		this.gameProgress.delete(playerId);
		this.showProgress.delete(playerId);
		this.subGameProgress.delete(playerId);
		this.players.delete(playerId);

		const token = this.tokenForPlayer.get(playerId);
		if (token) {
			this.rejoinTokens.delete(token);
			this.tokenForPlayer.delete(playerId);
		}

		this.historyManager.SendAndSaveToHistory('PLAYER_LEFT', playerId);
	}

	/**
	 * Lowest colour slot nobody is using.
	 *
	 * Freeing a slot when a player leaves keeps a two-player show on the first
	 * two colours even after someone rejoins.
	 */
	private nextFreeColorIndex(): PlayerColorIndex {
		const taken = new Set(Array.from(this.players.values()).map((player) => player.colorIndex));

		for (let index = 0; index < PLAYER_COLOR_COUNT; index++) {
			if (!taken.has(index)) {
				return index;
			}
		}

		// More players than slots: wrap round rather than refusing the join.
		return this.players.size % PLAYER_COLOR_COUNT;
	}

	private addPlayer(playerId: PlayerId, name: string, link: string): Player {
		// A returning player keeps the slot their seat already held.
		const existing = this.players.get(playerId);

		const player: Player = {
			id: playerId,
			name: name,
			link: link,
			colorIndex: existing?.colorIndex ?? this.nextFreeColorIndex(),
			connected: true,
		};

		this.players.set(playerId, player);

		if (!this.tokenForPlayer.has(playerId)) {
			const token = `${playerId}.${Math.random().toString(36).slice(2)}`;
			this.tokenForPlayer.set(playerId, token);
			this.rejoinTokens.set(token, playerId);
		}

		this.historyManager.SendAndSaveToHistory(
			'PLAYER_JOINED',
			playerId,
			name,
			link,
			player.colorIndex,
		);

		return player;
	}

	public clearGame(): void {
		this.gameProgress.clear();
		this.subGameProgress.clear();

		this.players.forEach((player) => {
			this.historyManager.SendAndSaveToHistory('GAME_POINTS_CHANGED', player.id, 0);
		});
	}

	public getSubGamePoints(uuid: PlayerId): number {
		return this.subGameProgress.get(uuid) ?? 0;
	}

	public setSubGamePoints(uuid: PlayerId, points: number): void {
		this.subGameProgress.set(uuid, points);
	}

	public getGamePoints(uuid: PlayerId): number {
		return this.gameProgress.get(uuid) ?? 0;
	}

	public getShowPoints(uuid: PlayerId): number {
		return this.showProgress.get(uuid) ?? 0;
	}

	public setGamePoints(uuid: PlayerId, points: number): void {
		this.gameProgress.set(uuid, points);

		this.historyManager.SendAndSaveToHistory('GAME_POINTS_CHANGED', uuid, points);
	}

	public setShowPoints(uuid: PlayerId, points: number): void {
		this.showProgress.set(uuid, points);

		this.historyManager.SendAndSaveToHistory('SHOW_POINTS_CHANGED', uuid, points);
	}

	public getPlayers(): Player[] {
		return Array.from(this.players.values());
	}

	/** Everything a joining client needs to draw the roster and scoreboard. */
	public getSnapshot() {
		return this.getPlayers().map((player) => ({
			id: player.id,
			name: player.name,
			link: player.link,
			colorIndex: player.colorIndex,
			connected: player.connected,
			showPoints: this.getShowPoints(player.id),
			gamePoints: this.getGamePoints(player.id),
		}));
	}
}
