import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { currentGameState } from './GameStore';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import { gameModules } from '$games/registry';
import type { GameId } from 'gameshow-lib/OpaqueTypes';
import { nextGameSound } from './AudioStore';
import type { Sound } from '$lib/components/sounds/Sound';

/** The real sounds are created by the root layout, which no unit test runs. */
function silentSound(): Sound {
	return { play: () => {}, stop: () => {} } as unknown as Sound;
}

const FIRST_GAME: GameId = gameModules[0].id;

/** How long the title card and the scoreboard stay up, per GameStore. */
const NEXT_GAME_CARD_MS = 10_000;
const SCOREBOARD_MS = 25_000;

describe('screen transitions', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		nextGameSound.set(silentSound());
		currentGameState.stopGame();
	});

	afterEach(() => {
		currentGameState.stopGame();
		vi.useRealTimers();
	});

	it('shows the title card before the game', () => {
		currentGameState.startGame(FIRST_GAME, 1);

		expect(get(currentGameState).type).toBe(ShowScreen.NEXT_GAME);
	});

	it('moves to the game once the title card has played', () => {
		currentGameState.startGame(FIRST_GAME, 1);

		vi.advanceTimersByTime(NEXT_GAME_CARD_MS);

		expect(get(currentGameState).type).toBe(ShowScreen.INGAME);
	});

	it('returns to pause once the scoreboard has played', () => {
		currentGameState.stopGameWithWinner('p1');
		expect(get(currentGameState).type).toBe(ShowScreen.SHOW_POINTS);

		vi.advanceTimersByTime(SCOREBOARD_MS);

		expect(get(currentGameState).type).toBe(ShowScreen.PAUSE);
	});

	it('does not blank the next game when the scoreboard timer expires', () => {
		currentGameState.stopGameWithWinner('p1');

		// The gamemaster starts the next game while the scoreboard is still up.
		vi.advanceTimersByTime(5_000);
		currentGameState.startGame(FIRST_GAME, 1);
		vi.advanceTimersByTime(NEXT_GAME_CARD_MS);
		expect(get(currentGameState).type).toBe(ShowScreen.INGAME);

		// Regression: the stale 25s timer used to fire here and slam the board
		// back to PAUSE roughly fifteen seconds into the new game.
		vi.advanceTimersByTime(SCOREBOARD_MS);

		expect(get(currentGameState).type).toBe(ShowScreen.INGAME);
	});

	it('does not jump into the game after the title card was interrupted', () => {
		currentGameState.startGame(FIRST_GAME, 1);

		vi.advanceTimersByTime(2_000);
		currentGameState.stopGame();

		vi.advanceTimersByTime(NEXT_GAME_CARD_MS);

		// Regression: the pending 10s timer used to fire regardless.
		expect(get(currentGameState).type).toBe(ShowScreen.PAUSE);
	});

	it('lets an immediate jump override a running title card', () => {
		currentGameState.startGame(FIRST_GAME, 1);
		currentGameState.showGameImmediately(FIRST_GAME);

		expect(get(currentGameState).type).toBe(ShowScreen.INGAME);

		vi.advanceTimersByTime(NEXT_GAME_CARD_MS * 2);

		expect(get(currentGameState).type).toBe(ShowScreen.INGAME);
	});

	it('keeps the winner screen up rather than falling back to pause', () => {
		currentGameState.stopGameWithWinner('p1');
		vi.advanceTimersByTime(5_000);

		currentGameState.endShowWithWinner('p1');
		vi.advanceTimersByTime(SCOREBOARD_MS);

		expect(get(currentGameState).type).toBe(ShowScreen.WINNER_SCREEN);
	});

	it('shows the game number the server sent, not a local count', () => {
		// A client that reconnected mid-show has no idea how many games have
		// been played, so the number has to come from the server.
		currentGameState.startGame(FIRST_GAME, 4);

		const screen = get(currentGameState);
		expect(screen.type === ShowScreen.NEXT_GAME && screen.gameNumber).toBe(4);
	});
});
