import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { KartenkundeGameManager } from './KartenkundeGameManager';
import { FakeSocket } from '$lib/testing/FakeSocket';
import {
	currentQuestion,
	currentQuestionNumber,
	gamemasterAnswerPreview,
	isRoundOpen,
	kartenkundePointsToWin,
	kartenkundeQuestions,
	myGuess,
	playersLockedIn,
	playersWhoGuessed,
	resetKartenkundeRound,
	roundResult,
	roundsWon,
	totalQuestions
} from './stores';
import type { PlayerId } from 'gameshow-lib/OpaqueTypes';

const BERLIN = { lat: 52.52, lng: 13.405 };
const PLAYER_A = 'player-a' as PlayerId;
const PLAYER_B = 'player-b' as PlayerId;

describe('KartenkundeGameManager (client)', () => {
	let socket: FakeSocket;
	let manager: KartenkundeGameManager;

	beforeEach(() => {
		resetKartenkundeRound();
		currentQuestion.set(null);
		roundsWon.set([]);
		kartenkundeQuestions.set([]);
		socket = new FakeSocket();
		manager = new KartenkundeGameManager(socket.asAppSocket());
		manager.registerEvents();
	});

	describe('game setup', () => {
		it('stores the round target and question count', () => {
			socket.receive('KARTENKUNDE_STARTED', 4, 12);

			expect(get(kartenkundePointsToWin)).toBe(4);
			expect(get(totalQuestions)).toBe(12);
		});

		it('shows the question the server sent', () => {
			socket.receive('KARTENKUNDE_QUESTION_SHOWN', 'Wo liegt Berlin?', 3);

			expect(get(currentQuestion)).toBe('Wo liegt Berlin?');
			expect(get(currentQuestionNumber)).toBe(3);
		});

		it('clears the previous round when a new question arrives', () => {
			socket.receive('KARTENKUNDE_QUESTION_SHOWN', 'Erste Frage', 1);
			manager.placeGuess(BERLIN);
			socket.receive('KARTENKUNDE_LOCKED_IN', PLAYER_A);

			socket.receive('KARTENKUNDE_QUESTION_SHOWN', 'Zweite Frage', 2);

			expect(get(myGuess)).toBeNull();
			expect(get(playersLockedIn)).toEqual([]);
			expect(get(roundResult)).toBeNull();
		});
	});

	describe('guessing', () => {
		it('emits the guess and remembers it locally', () => {
			manager.placeGuess(BERLIN);

			expect(socket.emitted).toEqual([
				{ event: 'KARTENKUNDE_PLACE_GUESS', args: [BERLIN] }
			]);
			expect(get(myGuess)).toEqual(BERLIN);
		});

		it('tracks who has guessed without knowing where', () => {
			socket.receive('KARTENKUNDE_GUESS_PLACED', PLAYER_A);
			socket.receive('KARTENKUNDE_GUESS_PLACED', PLAYER_B);

			expect(get(playersWhoGuessed)).toEqual([PLAYER_A, PLAYER_B]);
		});

		it('does not list the same player twice', () => {
			socket.receive('KARTENKUNDE_GUESS_PLACED', PLAYER_A);
			socket.receive('KARTENKUNDE_GUESS_PLACED', PLAYER_A);

			expect(get(playersWhoGuessed)).toEqual([PLAYER_A]);
		});

		it('emits a lock-in', () => {
			manager.lockIn();

			expect(socket.emitted).toEqual([{ event: 'KARTENKUNDE_LOCK_IN', args: [] }]);
		});

		it('tracks who has locked in', () => {
			socket.receive('KARTENKUNDE_LOCKED_IN', PLAYER_B);

			expect(get(playersLockedIn)).toEqual([PLAYER_B]);
		});
	});

	describe('round state', () => {
		it('is closed before a question arrives', () => {
			expect(get(isRoundOpen)).toBe(false);
		});

		it('is open once a question is on screen', () => {
			socket.receive('KARTENKUNDE_QUESTION_SHOWN', 'Frage', 1);

			expect(get(isRoundOpen)).toBe(true);
		});

		it('closes once the answer is revealed', () => {
			socket.receive('KARTENKUNDE_QUESTION_SHOWN', 'Frage', 1);
			socket.receive('KARTENKUNDE_REVEALED', {
				questionId: 'q1',
				question: 'Frage',
				correctLocation: BERLIN,
				guesses: [],
				winnerId: null
			});

			expect(get(isRoundOpen)).toBe(false);
		});
	});

	describe('reveal and scores', () => {
		it('stores the round result', () => {
			const result = {
				questionId: 'q1',
				question: 'Wo liegt Berlin?',
				correctLocation: BERLIN,
				guesses: [{ playerId: PLAYER_A, location: BERLIN, distanceKm: 0 }],
				winnerId: PLAYER_A as string
			};

			socket.receive('KARTENKUNDE_REVEALED', result);

			expect(get(roundResult)).toEqual(result);
		});

		it('stores the running tally', () => {
			socket.receive('KARTENKUNDE_SCORES', [
				{ playerId: PLAYER_A, roundsWon: 2 },
				{ playerId: PLAYER_B, roundsWon: 1 }
			]);

			expect(get(roundsWon)).toHaveLength(2);
		});

		it('keeps the gamemaster answer preview separate from the player view', () => {
			socket.receive('KARTENKUNDE_ANSWER_PREVIEW', BERLIN);

			expect(get(gamemasterAnswerPreview)).toEqual(BERLIN);
			// The player-facing question carries no location.
			expect(get(currentQuestion)).toBeNull();
		});
	});

	describe('gamemaster actions', () => {
		it('sends the configured question set on start', () => {
			const questions = [{ id: 'q1', question: 'Frage', location: BERLIN }];
			kartenkundeQuestions.set(questions);
			kartenkundePointsToWin.set(5);

			manager.startGameAsGamemaster();

			expect(socket.emitted).toEqual([
				{ event: 'KARTENKUNDE_START', args: [questions, 5] }
			]);
		});

		it('emits next question and reveal', () => {
			manager.nextQuestion();
			manager.reveal();

			expect(socket.emitted.map((entry) => entry.event)).toEqual([
				'KARTENKUNDE_NEXT_QUESTION',
				'KARTENKUNDE_REVEAL'
			]);
		});
	});
});
