import type { AppSocket } from '$services/GameManager';

/**
 * Client-side half of a game: turns server events into store updates and
 * gamemaster actions into emits.
 *
 * Which game this is, and how it is rendered, lives in the module manifest
 * (`src/lib/games/<name>/module.ts`) rather than in a `canHandle` switch.
 */
export abstract class BasicGameManager {
	protected readonly Socket: AppSocket;

	public constructor(socket: AppSocket) {
		this.Socket = socket;
	}

	/** Subscribe to this game's server events. Called once on connect. */
	public abstract registerEvents(): void;

	/** Ask the server to start this game, using the gamemaster's settings. */
	public abstract startGameAsGamemaster(): void;

	/**
	 * Restore this game's stores from the slice the server put in STATE_SYNC.
	 *
	 * Optional: a game with no mid-round state to recover can leave it out.
	 */
	public applySnapshot?(snapshot: unknown): void;
}
