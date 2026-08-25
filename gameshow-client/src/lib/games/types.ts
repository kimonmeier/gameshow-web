import type { ComponentType } from 'svelte';
import type { GameId } from 'gameshow-lib/OpaqueTypes';
import type { GameLayout } from 'gameshow-lib/enum/GameLayout';
import type { AppSocket } from '$services/GameManager';
import type { BasicGameManager } from '$services/games/BaiscGameManager';

/**
 * How a game hands over the values its gamemaster tab collected.
 *
 * Only settings belong here - the things typed in before the game runs. Live
 * round state is rebuilt from the server on reconnect, so exporting it would
 * only produce a snapshot that is stale the moment it is written.
 */
export interface GameSettingsSource {
	/** Serializable snapshot of everything the gamemaster configured. */
	export(): Record<string, unknown>;

	/** One line for the export overview, so a mistake is visible before saving. */
	summary(): string;

	/**
	 * Applies a snapshot from an export file.
	 *
	 * The file is hand-editable, so this must survive anything: it takes the
	 * fields it understands and returns a message for each one it skipped.
	 */
	import(data: Record<string, unknown>): string[];
}

/**
 * Everything the app needs to know about one game.
 *
 * This replaces what used to be spread across the GameType enum, two switch
 * statements in GameStore, the tabs array on the gamemaster page, and the
 * hand-built manager list in GameManager. Adding a game now means writing one
 * of these in `src/lib/games/<name>/module.ts` - the registry picks it up.
 */
export interface ClientGameModule {
	/** Must match the server module's id. */
	readonly id: GameId;

	/** Shown in the gamemaster's game picker and on the "next game" screen. */
	readonly displayName: string;

	/** Where this game sits in the gamemaster's tab strip. Lower comes first. */
	readonly order?: number;

	/** Full-screen view shown to players and the public screen during the game. */
	readonly screen: ComponentType;

	/** Optional per-player control strip rendered under the game screen. */
	readonly control?: ComponentType;

	/** Optional gamemaster panel tab for setting this game up and driving it. */
	readonly gamemasterTab?: ComponentType;

	/** Exposes this game's configured settings to the export tab. */
	readonly settings?: GameSettingsSource;

	/** How each player's score is drawn on their card during this game. */
	readonly pointLayout: GameLayout;

	/** Number of pips to draw when pointLayout is POINTS_MAX. */
	readonly maxPoints?: number;

	/** Builds this game's client-side event handler. */
	createManager(socket: AppSocket): BasicGameManager;
}
