import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';
import { ClientToServerEvents } from 'gameshow-lib/ClientToServerEvents';
import { ServerToClientEvents } from 'gameshow-lib/ServerToClientEvents';
import { EventParams } from 'socket.io/dist/typed-events';
import { AppServer, AppSocket } from './App';
import { BasicManager } from './BasicManager';
import { EventType } from './EventTypes';
import { HistoryManager } from './HistoryManager';
import PlayerManager from './PlayerManager';
import { BrainBattleEventBus } from '../eventbus/Events';
import { Clock } from './Clock';
import { gamemasterOnly } from './Authorization';
import { ShowSnapshot } from 'gameshow-lib/models/ShowSnapshot';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import { GameInstance } from './GameContext';
import { GameId } from 'gameshow-lib/OpaqueTypes';

/** Delay between announcing the winner and crediting their show points. */
const POINT_AWARD_DELAY_MS = 10_000;

/**
 * Owns everything that is true across the whole show rather than inside one
 * game: the buzzer, who holds control, the scoreboard, and deciding who won
 * the game that just ended.
 *
 * This is core, not a game module - it is allowed the full PlayerManager.
 * Games get the narrower GameContext instead.
 */
export class ShowManager implements BasicManager {
	private readonly connection: AppServer;
	private readonly playerManager: PlayerManager;
	private readonly historyManager: HistoryManager;
	private readonly eventbus: BrainBattleEventBus;
	private readonly clock: Clock;

	private readonly buzzerPressed: Map<PlayerId, number> = new Map();
	private playerControls: PlayerId[] = [];
	/** Which game of the show we are on. Game N is worth N show points. */
	private currentGameNumber: number = 0;
	private pointsNeededToWin: number = 0;
	private showStarted: boolean = false;
	private buzzerLocked: boolean = false;
	private streamerName: string | null = null;
	private gamemasterCamLink: string | null = null;
	/** Set by App so the snapshot can include each game's own state. */
	private games: Map<GameId, GameInstance> = new Map();
	/** Which game is currently on air, for the snapshot. */
	private runningGameId: GameId | null = null;
	/** Guards against awarding the same game twice. */
	private gameFinished: boolean = false;

	public constructor(
		connection: AppServer,
		playerManager: PlayerManager,
		historyManager: HistoryManager,
		eventbus: BrainBattleEventBus,
		clock: Clock,
	) {
		this.connection = connection;
		this.playerManager = playerManager;
		this.historyManager = historyManager;
		this.eventbus = eventbus;
		this.clock = clock;

		eventbus.registerToEvent({
			event: 'SWAP_CONTROLS',
			listener: () => this.swapPlayerControls(),
		});

		// Without this listener the games that dispatch FINISH_GAME_ANNOUNCE_WINNER
		// (e.g. Memory when its last round ends) could never actually end.
		eventbus.registerToEvent({
			event: 'FINISH_GAME_ANNOUNCE_WINNER',
			listener: () => this.finishCurrentGameAndAnnounceWinner(),
		});

		eventbus.registerToEvent({
			event: 'GAME_STARTED',
			listener: (event) => {
				this.currentGameNumber += 1;
				this.runningGameId = event.payload.gameId;
				this.gameFinished = false;

				// Every client switches screen off this, not off its own local state.
				this.sendMessage(
					'GAME_SCREEN_STARTED',
					event.payload.gameId,
					this.currentGameNumber,
					false,
				);
			},
		});

		// Games report scoring through the bus rather than touching the
		// scoreboard, so the show stays the single writer of points.
		eventbus.registerToEvent({
			event: 'PLAYER_SCORED',
			listener: (event) => {
				const { playerId, points } = event.payload;
				this.playerManager.setGamePoints(
					playerId,
					this.playerManager.getGamePoints(playerId) + points,
				);
			},
		});
	}

	public registerSocket(socket: AppSocket, uuid: PlayerId): void {
		const gm = <Ev extends keyof ClientToServerEvents>(
			event: Ev,
			handler: ClientToServerEvents[Ev],
		): ClientToServerEvents[Ev] =>
			gamemasterOnly(
				socket,
				String(event),
				handler as (...args: unknown[]) => void,
			) as ClientToServerEvents[Ev];

		socket
			// Player-initiated: anyone in the show may buzz.
			.on('PLAYER_BUZZED', (time) => this.playerBuzzed(uuid, time))
			// Everything below drives the show and is gamemaster-only.
			.on(
				'CHANGE_GAME_POINTS',
				gm('CHANGE_GAME_POINTS', (id, points) => this.playerManager.setGamePoints(id, points)),
			)
			.on(
				'CHANGE_SHOW_POINTS',
				gm('CHANGE_SHOW_POINTS', (id, points) => this.playerManager.setShowPoints(id, points)),
			)
			.on(
				'LOCK_BUZZER',
				gm('LOCK_BUZZER', () => this.lockBuzzer()),
			)
			.on(
				'RELEASE_BUZZER',
				gm('RELEASE_BUZZER', () => this.releaseBuzzer()),
			)
			.on(
				'PLAY_SOUND',
				gm('PLAY_SOUND', (sound) => this.sendMessage('SOUND_STARTED', sound)),
			)
			.on(
				'STOP_SOUND',
				gm('STOP_SOUND', (sound) => this.sendMessage('SOUND_STOPPED', sound)),
			)
			.on(
				'START_SHOW',
				gm('START_SHOW', (points) => this.startShow(points)),
			)
			.on(
				'GIVE_PLAYER_CONTROL',
				gm('GIVE_PLAYER_CONTROL', (playerId) => this.givePlayerControl(playerId)),
			)
			.on(
				'TAKE_PLAYER_CONTROL',
				gm('TAKE_PLAYER_CONTROL', (playerId) => this.takePlayerControl(playerId)),
			)
			.on(
				'SET_STREAMER_NAME',
				gm('SET_STREAMER_NAME', (name) => {
					this.streamerName = name;
					this.sendMessage('STREAMER_NAME_SET', name);
				}),
			)
			// Expert overrides: deliberate escape hatches for a wedged show.
			.on(
				'FORCE_SCREEN',
				gm('FORCE_SCREEN', (screen, gameId) => this.forceScreen(screen, gameId)),
			)
			.on(
				'FORCE_FINISH_GAME',
				gm('FORCE_FINISH_GAME', () => this.finishCurrentGameAndAnnounceWinner()),
			)
			.on(
				'FORCE_STATE_SYNC',
				gm('FORCE_STATE_SYNC', () => this.broadcastSnapshot()),
			)
			.on(
				'SET_STREAMER_CAM_LINK',
				gm('SET_STREAMER_CAM_LINK', (link) => {
					this.gamemasterCamLink = link;
					this.sendMessage('GAMEMASTER_CAM_LINK_SET', link);
				}),
			);
	}

	public unregisterSocket(socket: AppSocket, uuid: PlayerId): void {}

	private sendMessage<Ev extends EventType>(
		ev: Ev,
		...args: EventParams<ServerToClientEvents, Ev>
	) {
		this.historyManager.SendAndSaveToHistory(ev, ...args);
	}

	private startShow(pointsNeededToWin: number): void {
		this.pointsNeededToWin = pointsNeededToWin;
		this.showStarted = true;

		// The client sends the target score; forward it so every screen agrees
		// on how many points the show is played to.
		this.sendMessage('SHOW_STARTED', pointsNeededToWin);
	}

	private playerBuzzed(id: PlayerId, time: number): void {
		if (this.buzzerPressed.has(id)) {
			return;
		}

		this.buzzerPressed.set(id, time);
		this.sendMessage('PLAYER_BUZZED', id, time);
	}

	private lockBuzzer() {
		this.buzzerLocked = true;
		this.sendMessage('BUZZER_LOCKED');
	}

	private releaseBuzzer() {
		this.buzzerPressed.clear();
		this.buzzerLocked = false;
		this.sendMessage('BUZZER_RELEASED');
	}

	/** Wired by App once the game modules are built. */
	public attachGames(games: Map<GameId, GameInstance>): void {
		this.games = games;
	}

	/**
	 * The state of the show in one message, for a client that just joined or
	 * came back from a drop. Each game contributes its own slice, so this stays
	 * ignorant of what any particular game is.
	 */
	public buildSnapshot(): ShowSnapshot {
		const games: Record<string, unknown> = {};

		for (const [id, game] of this.games) {
			const slice = game.getSnapshot?.();

			if (slice !== undefined) {
				games[id] = slice;
			}
		}

		return {
			serverNow: this.clock.now(),
			showStarted: this.showStarted,
			pointsNeededToWin: this.pointsNeededToWin,
			currentGameNumber: this.currentGameNumber,
			runningGameId: this.runningGameId,
			players: this.playerManager.getSnapshot(),
			controlHolders: this.controlHolders,
			buzzerLocked: this.buzzerLocked,
			streamerName: this.streamerName,
			gamemasterCamLink: this.gamemasterCamLink,
			games,
		};
	}

	/** Sends the snapshot to one socket only. */
	public sendSnapshotTo(socket: AppSocket): void {
		socket.emit('STATE_SYNC', this.buildSnapshot());
	}

	/** Re-syncs every connected client. Expert override. */
	public broadcastSnapshot(): void {
		this.sendMessage('STATE_SYNC', this.buildSnapshot());
	}

	/**
	 * Puts every client on a chosen screen, bypassing the normal flow.
	 *
	 * Switching to the in-game screen reuses GAME_SCREEN_STARTED so clients
	 * take the same path they would during a normal start.
	 */
	private forceScreen(screen: ShowScreen, gameId?: string): void {
		if (screen === ShowScreen.INGAME) {
			if (!gameId) {
				console.warn('FORCE_SCREEN to INGAME needs a gameId; ignoring');
				return;
			}

			this.runningGameId = gameId as GameId;
			// Expert override: straight to the board, no title card.
			this.sendMessage('GAME_SCREEN_STARTED', gameId, Math.max(this.currentGameNumber, 1), true);
			return;
		}

		this.runningGameId = null;
		this.sendMessage('CHANGE_SCREEN', screen);
	}

	public finishCurrentGameAndAnnounceWinner(): void {
		// A game can reach here from several directions - its own end condition,
		// a timer, or the gamemaster's override. Awarding twice would hand the
		// winner double show points.
		if (this.gameFinished) {
			return;
		}

		this.takePlayersControl();

		const players = this.playerManager.getPlayers();

		if (players.length === 0) {
			return;
		}

		this.gameFinished = true;

		const scores = players.map((player) => ({
			id: player.id,
			points: this.playerManager.getGamePoints(player.id),
		}));

		const highestPoints = Math.max(...scores.map((entry) => entry.points));
		const leaders = scores.filter((entry) => entry.points === highestPoints);

		// A draw is a legitimate outcome, not a crash. Hand it back to the
		// gamemaster instead of picking an arbitrary winner mid-show.
		this.runningGameId = null;

		if (leaders.length !== 1) {
			this.sendMessage('GAME_ENDED_IN_DRAW');
			this.playerManager.clearGame();
			return;
		}

		const winnerId = leaders[0].id;
		const pointsAwarded = Math.max(this.currentGameNumber, 1);

		const total = this.playerManager.getShowPoints(winnerId) + pointsAwarded;
		this.playerManager.setShowPoints(winnerId, total);
		this.sendMessage('PLAYER_WON_CURRENT_GAME', winnerId, pointsAwarded);
		this.sendMessage('SOUND_STARTED', GameMasterAudioType.GAME_FINISHED);

		this.playerManager.clearGame();

		this.clock.after(POINT_AWARD_DELAY_MS, () => {
			if (this.showStarted && this.pointsNeededToWin > 0 && total >= this.pointsNeededToWin) {
				this.sendMessage('SHOW_WON', winnerId);
			}
		});
	}

	public givePlayerControl(playerId: PlayerId): void {
		if (this.playerControls.includes(playerId)) {
			return;
		}

		this.playerControls.push(playerId);

		this.sendMessage('PLAYER_CONTROL_GIVEN', playerId);
	}

	public givePlayersControl(): void {
		this.playerManager.getPlayers().forEach((player) => this.givePlayerControl(player.id));
	}

	public takePlayerControl(playerId: PlayerId): void {
		this.playerControls = this.playerControls.filter((x) => x != playerId);

		this.sendMessage('PLAYER_CONTROL_TAKEN', playerId);
	}

	public takePlayersControl(): void {
		this.playerControls.forEach((playerId) => {
			this.sendMessage('PLAYER_CONTROL_TAKEN', playerId);
		});

		this.playerControls = [];
	}

	public swapPlayerControls(): void {
		const players = this.playerManager.getPlayers();

		const nextHolders = players
			.filter((player) => !this.playerControls.includes(player.id))
			.map((player) => player.id);

		// With nobody to hand over to, swapping would leave the show with no
		// player in control at all - a dead end nobody can click out of.
		if (nextHolders.length === 0) {
			return;
		}

		this.takePlayersControl();

		nextHolders.forEach((playerId) => this.givePlayerControl(playerId));
	}

	/** Who currently holds control, for snapshots. */
	public get controlHolders(): PlayerId[] {
		return [...this.playerControls];
	}
}
