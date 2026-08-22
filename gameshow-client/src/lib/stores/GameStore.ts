import { get, writable, type Readable, type Updater } from 'svelte/store';
import type { ComponentType } from 'svelte';
import type { GameScreenInfo } from '$lib/models/Game';
import { nextGameSound } from './AudioStore';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import type { GameId } from 'gameshow-lib/OpaqueTypes';
import { requireGameModule } from '$games/registry';

/** How long the "next game" title card stays up before the game appears. */
const NEXT_GAME_CARD_MS = 10_000;
/** How long the post-game scoreboard stays up before returning to pause. */
const SCOREBOARD_MS = 25_000;

export interface GameStateStore extends Readable<GameScreenInfo> {
	stopGame: () => void;
	stopGameWithWinner: (playerId: string) => void;
	endShowWithWinner: (playerId: string) => void;
	/** `gameNumber` comes from the server so every screen agrees on it. */
	startGame: (game: GameId, gameNumber: number) => void;
	/** Skip the title card - used when joining a game already in progress. */
	showGameImmediately: (game: GameId) => void;
	/** Jump to the scoreboard without ending a game. Expert override. */
	showScoreboard: () => void;
}

export interface MockedGameStateStore extends GameStateStore {
	set: (this: void, info: GameScreenInfo) => void;
	update: (this: void, info: Updater<GameScreenInfo>) => void;
}

function createGameStateStore(): MockedGameStateStore {
	const { set, update, subscribe } = writable<GameScreenInfo>({ type: ShowScreen.PAUSE });


	/**
	 * The one pending screen transition, if any.
	 *
	 * Every transition cancels the previous one. Without this the scoreboard's
	 * 25s "back to pause" timer would still fire after the gamemaster had
	 * already started the next game, blanking the board mid-play.
	 */
	let pendingTransition: ReturnType<typeof setTimeout> | undefined;

	function scheduleTransition(run: () => void, delayMs: number): void {
		cancelTransition();
		pendingTransition = setTimeout(() => {
			pendingTransition = undefined;
			run();
		}, delayMs);
	}

	function cancelTransition(): void {
		if (pendingTransition) {
			clearTimeout(pendingTransition);
			pendingTransition = undefined;
		}
	}

	return {
		set,
		subscribe,
		update,
		stopGame: () => {
			cancelTransition();
			set({
				type: ShowScreen.PAUSE
			});
			gameshowControlType.set(undefined);
		},
		stopGameWithWinner: (playerId) => {
			cancelTransition();
			gameWinner.set(playerId);

			set({
				type: ShowScreen.SHOW_POINTS,
				playerId: playerId
			});

			gameshowControlType.set(undefined);

			scheduleTransition(
				() =>
					set({
						type: ShowScreen.PAUSE
					}),
				SCOREBOARD_MS
			);
		},
		startGame: (game: GameId, gameNumber: number) => {
			// Everything about the game - its name, screen, control strip and
			// scoring display - comes from its module manifest.
			const module = requireGameModule(game);

			cancelTransition();
			set({
				type: ShowScreen.NEXT_GAME,
				gameName: module.displayName,
				// The server counts the games; a local counter would drift from it
				// the moment this client reconnected mid-show.
				gameNumber
			});

			get(nextGameSound).play();

			scheduleTransition(() => {
				set({
					type: ShowScreen.INGAME,
					game: module.id,
					component: module.screen,
					pointLayout: module.pointLayout,
					maxPoints: module.maxPoints ?? 0
				});
				gameshowControlType.set(module.control);
			}, NEXT_GAME_CARD_MS);
		},
		showGameImmediately: (game: GameId) => {
			const module = requireGameModule(game);

			cancelTransition();

			set({
				type: ShowScreen.INGAME,
				game: module.id,
				component: module.screen,
				pointLayout: module.pointLayout,
				maxPoints: module.maxPoints ?? 0
			});
			gameshowControlType.set(module.control);
		},
		showScoreboard: () => {
			cancelTransition();
			set({ type: ShowScreen.SHOW_POINTS, playerId: get(gameWinner) ?? '' });
			gameshowControlType.set(undefined);
		},
		endShowWithWinner: (playerId) => {
			cancelTransition();
			set({
				type: ShowScreen.WINNER_SCREEN,
				playerId
			});
		}
	};
}

export const currentGameState: GameStateStore = createGameStateStore();
export const gameshowStarted = writable<boolean>(false);
export const gameMasterStreamerName = writable<string>('LH_Lucky');
export const gamemasterCamLink = writable<string | null>(null);
export const maxPointsToWin = writable<number>(0);
export const gameWinner = writable<string | null>(null);
export const gameshowControlType = writable<ComponentType | undefined>();
