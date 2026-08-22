import { get } from 'svelte/store';
import { BasicGameManager } from '$services/games/BaiscGameManager';
import type { GeoLocation } from 'gameshow-lib/models/GeoLocation';
import type { PlayerId } from 'gameshow-lib/OpaqueTypes';
import type { KartenkundeRoundResult } from 'gameshow-lib/games/kartenkunde/KartenkundeQuestion';

/** Mirror of the server's kartenkunde snapshot shape. */
type KartenkundeSnapshot = {
	questionNumber: number;
	totalQuestions: number;
	pointsToWin: number;
	question?: string;
	lockedIn: PlayerId[];
	scores: { playerId: PlayerId; roundsWon: number }[];
	lastResult?: KartenkundeRoundResult;
};
import {
	currentQuestion,
	currentQuestionNumber,
	gamemasterAnswerPreview,
	kartenkundePointsToWin,
	kartenkundeQuestions,
	myGuess,
	playersLockedIn,
	playersWhoGuessed,
	resetKartenkundeRound,
	roundResult,
	roundsWon,
	totalQuestions,
} from './stores';
import { leafletMarkers } from '$components/map/LeafletStore';

export class KartenkundeGameManager extends BasicGameManager {
	public registerEvents(): void {
		this.Socket.on('KARTENKUNDE_STARTED', (pointsToWin, questionCount) => {
			kartenkundePointsToWin.set(pointsToWin);
			totalQuestions.set(questionCount);
			roundsWon.set([]);
			resetKartenkundeRound();
		})
			.on('KARTENKUNDE_QUESTION_SHOWN', (question, questionNumber) => {
				resetKartenkundeRound();
				currentQuestion.set(question);
				currentQuestionNumber.set(questionNumber);
			})
			.on('KARTENKUNDE_GUESS_PLACED', (playerId) => {
				playersWhoGuessed.update((ids) => (ids.includes(playerId) ? ids : [...ids, playerId]));
			})
			.on('KARTENKUNDE_LOCKED_IN', (playerId) => {
				playersLockedIn.update((ids) => (ids.includes(playerId) ? ids : [...ids, playerId]));
			})
			.on('KARTENKUNDE_REVEALED', (result) => {
				roundResult.set(result);

				leafletMarkers.clearMarker();

				result.guesses.forEach((guess) => {
					leafletMarkers.addMarker(guess.location);
				});
				leafletMarkers.addMarker(result.correctLocation);
			})
			.on('KARTENKUNDE_SCORES', (scores) => {
				roundsWon.set(scores);
			})
			.on('KARTENKUNDE_ANSWER_PREVIEW', (location) => {
				gamemasterAnswerPreview.set(location);
			});
	}

	/** Restore the running question and tally after a reconnect. */
	public applySnapshot(snapshot: unknown): void {
		const state = snapshot as KartenkundeSnapshot;

		kartenkundePointsToWin.set(state.pointsToWin);
		totalQuestions.set(state.totalQuestions);
		currentQuestionNumber.set(state.questionNumber);
		currentQuestion.set(state.question ?? null);
		playersLockedIn.set(state.lockedIn);
		roundsWon.set(state.scores);
		// Present only once the server has revealed; still null mid-round.
		roundResult.set(state.lastResult ?? null);
	}

	public startGameAsGamemaster(): void {
		this.Socket.emit('KARTENKUNDE_START', get(kartenkundeQuestions), get(kartenkundePointsToWin));
	}

	/** Move this client's marker. Repeatable until locked in. */
	public placeGuess(location: GeoLocation): void {
		myGuess.set(location);
		this.Socket.emit('KARTENKUNDE_PLACE_GUESS', location);
	}

	/** Commit to the current marker. */
	public lockIn(): void {
		this.Socket.emit('KARTENKUNDE_LOCK_IN');
	}

	public nextQuestion(): void {
		this.Socket.emit('KARTENKUNDE_NEXT_QUESTION');
	}

	public reveal(): void {
		this.Socket.emit('KARTENKUNDE_REVEAL');
	}
}
