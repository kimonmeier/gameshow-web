import type { PlayerId } from '../OpaqueTypes';
import type { PlayerColorIndex } from '../PlayerColor';

export type PlayerSnapshot = {
	id: PlayerId;
	name: string;
	link: string;
	/** The player's colour slot for the whole show. */
	colorIndex: PlayerColorIndex;
	/** False while the player is dropped but inside the reconnect grace period. */
	connected: boolean;
	showPoints: number;
	gamePoints: number;
};

/**
 * The whole state of a running show in one message.
 *
 * Replaces replaying the event history at every new socket: a client that
 * joins mid-show gets where things stand, without re-firing the sounds and
 * screen transitions that got them there.
 */
export type ShowSnapshot = {
	/** Server clock at capture, so clients can convert deadlines to local time. */
	serverNow: number;
	showStarted: boolean;
	pointsNeededToWin: number;
	currentGameNumber: number;
	/** Game currently on air, or null between games. */
	runningGameId: string | null;
	players: PlayerSnapshot[];
	/** Players who currently hold control. */
	controlHolders: PlayerId[];
	buzzerLocked: boolean;
	streamerName: string | null;
	gamemasterCamLink: string | null;
	/**
	 * Per-game state, keyed by game module id. Only games with something in
	 * progress appear; each game owns the shape of its own entry.
	 */
	games: Record<string, unknown>;
};
