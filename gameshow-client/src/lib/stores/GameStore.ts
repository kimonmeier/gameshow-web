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
	startGame: (game: GameId) => void;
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

	let currentGameNumber = 0;

	return {
		set,
		subscribe,
		update,
		stopGame: () => {
			set({
				type: ShowScreen.PAUSE
			});
			gameshowControlType.set(undefined);
		},
		stopGameWithWinner: (playerId) => {
			gameWinner.set(playerId);

			set({
				type: ShowScreen.SHOW_POINTS,
				playerId: playerId
			});

			gameshowControlType.set(undefined);

			setTimeout(
				() =>
					set({
						type: ShowScreen.PAUSE
					}),
				SCOREBOARD_MS
			);
		},
		startGame: (game: GameId) => {
			// Everything about the game - its name, screen, control strip and
			// scoring display - comes from its module manifest.
			const module = requireGameModule(game);

			currentGameNumber += 1;
			set({
				type: ShowScreen.NEXT_GAME,
				gameName: module.displayName,
				gameNumber: currentGameNumber
			});

			get(nextGameSound).play();

			setTimeout(() => {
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
			set({ type: ShowScreen.SHOW_POINTS, playerId: get(gameWinner) ?? '' });
			gameshowControlType.set(undefined);
		},
		endShowWithWinner: (playerId) => {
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
