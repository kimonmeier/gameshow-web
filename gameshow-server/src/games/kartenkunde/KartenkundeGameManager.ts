import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { GeoLocation } from 'gameshow-lib/models/GeoLocation';
import {
	KartenkundeGuess,
	KartenkundeQuestion,
	KartenkundeRoundResult,
} from 'gameshow-lib/games/kartenkunde/KartenkundeQuestion';
import { distanceInKm } from 'gameshow-lib/helper/Geo';
import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';
import { AppSocket } from '../../core/App';
import { BasicGameManager } from '../BaiscGameManager';

/** How long the reveal stays on screen before the next question is offered. */
const REVEAL_HOLD_MS = 8_000;

type KartenkundeSnapshot = {
	questionNumber: number;
	totalQuestions: number;
	pointsToWin: number;
	question?: string;
	/** Who has locked in so far this round. */
	lockedIn: PlayerId[];
	scores: { playerId: PlayerId; roundsWon: number }[];
	/** Only present once the round has been revealed. */
	lastResult?: KartenkundeRoundResult;
};

/**
 * Kartenkunde: the gamemaster shows a question, players place a marker on the
 * map, and whoever is closest to the real location wins the round.
 *
 * The correct location and the opponent's marker are held on the server until
 * the reveal - a client never receives anything it could use to cheat.
 */
export class KartenkundeGameManager extends BasicGameManager {
	private questions: KartenkundeQuestion[] = [];
	private questionIndex = -1;
	private pointsToWin = 3;

	/** Current, not-yet-committed marker positions. */
	private guesses = new Map<PlayerId, GeoLocation>();
	private lockedIn = new Set<PlayerId>();
	private roundsWon = new Map<PlayerId, number>();
	private lastResult?: KartenkundeRoundResult;
	private revealed = false;
	/** Guards against ending the same game twice. */
	private finished = false;

	public registerSocket(socket: AppSocket, uuid: PlayerId): void {
		const gm = this.gamemasterGuard(socket);

		socket
			.on(
				'KARTENKUNDE_START',
				gm('KARTENKUNDE_START', (questions, pointsToWin) =>
					this.startGame(questions, pointsToWin),
				),
			)
			.on('KARTENKUNDE_NEXT_QUESTION', gm('KARTENKUNDE_NEXT_QUESTION', () => this.nextQuestion()))
			.on('KARTENKUNDE_REVEAL', gm('KARTENKUNDE_REVEAL', () => this.reveal()))
			// Player-initiated.
			.on('KARTENKUNDE_PLACE_GUESS', (location) => this.placeGuess(uuid, location))
			.on('KARTENKUNDE_LOCK_IN', () => this.lockIn(uuid));
	}

	private startGame(questions: KartenkundeQuestion[], pointsToWin: number): void {
		if (questions.length === 0) {
			throw new Error('Kartenkunde needs at least one question');
		}

		if (pointsToWin <= 0) {
			throw new Error('Kartenkunde needs a positive number of rounds to win');
		}

		this.questions = questions;
		this.pointsToWin = pointsToWin;
		this.questionIndex = -1;
		this.roundsWon = new Map();
		this.lastResult = undefined;
		this.finished = false;
		this.resetRound();

		this.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: this.ctx.id } },
		});

		this.sendMessage('KARTENKUNDE_STARTED', pointsToWin, questions.length);
		this.broadcastScores();

		this.nextQuestion();
	}

	private nextQuestion(): void {
		if (this.questions.length === 0) {
			return;
		}

		if (this.questionIndex + 1 >= this.questions.length) {
			// Ran out of questions before anyone hit the target: the show core
			// decides the winner on game points.
			this.finish();
			return;
		}

		this.questionIndex += 1;
		this.resetRound();

		const question = this.currentQuestion();

		this.sendMessage('KARTENKUNDE_QUESTION_SHOWN', question.question, this.questionIndex + 1);

		// The gamemaster panel may see the answer; nobody else does.
		this.sendMessageToGameMaster('KARTENKUNDE_ANSWER_PREVIEW', question.location);
	}

	private placeGuess(playerId: PlayerId, location: GeoLocation): void {
		if (!this.isRoundOpen() || this.lockedIn.has(playerId)) {
			return;
		}

		// Matches what the client allows, and cannot be bypassed from a console.
		if (!this.players.hasControl(playerId)) {
			return;
		}

		this.guesses.set(playerId, location);

		// Only that a guess exists - never where - so players cannot copy.
		this.sendMessage('KARTENKUNDE_GUESS_PLACED', playerId);
	}

	private lockIn(playerId: PlayerId): void {
		if (!this.isRoundOpen() || !this.guesses.has(playerId) || this.lockedIn.has(playerId)) {
			return;
		}

		if (!this.players.hasControl(playerId)) {
			return;
		}

		this.lockedIn.add(playerId);
		this.sendMessage('KARTENKUNDE_LOCKED_IN', playerId);

		// Only players who are actually reachable can still lock in; waiting on a
		// dropped one would stall the round for its whole grace period.
		const everyone = this.players.connected();
		if (everyone.length > 0 && everyone.every((player) => this.lockedIn.has(player.id))) {
			this.reveal();
		}
	}

	private reveal(): void {
		if (this.revealed || this.questionIndex < 0) {
			return;
		}

		const question = this.currentQuestion();
		this.revealed = true;

		const guesses: KartenkundeGuess[] = this.players
			.all()
			.filter((player) => this.guesses.has(player.id))
			.map((player) => {
				const location = this.guesses.get(player.id)!;
				return {
					playerId: player.id,
					location,
					distanceKm: distanceInKm(location, question.location),
				};
			});

		const winnerId = this.closestPlayer(guesses);

		const result: KartenkundeRoundResult = {
			questionId: question.id,
			question: question.question,
			correctLocation: question.location,
			guesses,
			winnerId,
		};

		this.lastResult = result;
		this.sendMessage('KARTENKUNDE_REVEALED', result);

		if (winnerId) {
			const winner = winnerId as PlayerId;
			this.roundsWon.set(winner, (this.roundsWon.get(winner) ?? 0) + 1);

			this.eventbus.dispatch({
				event: { type: 'PLAYER_SCORED', payload: { playerId: winner, points: 1 } },
			});

			this.sendMessage('SOUND_STARTED', GameMasterAudioType.SUCCESS_SOUND);
		}

		this.broadcastScores();

		if (winnerId && (this.roundsWon.get(winnerId as PlayerId) ?? 0) >= this.pointsToWin) {
			this.clock.after(REVEAL_HOLD_MS, () => this.finish());
		}
	}

	/** Closest guess, or null on an exact tie or when nobody guessed. */
	private closestPlayer(guesses: KartenkundeGuess[]): string | null {
		if (guesses.length === 0) {
			return null;
		}

		const shortest = Math.min(...guesses.map((guess) => guess.distanceKm));
		const closest = guesses.filter((guess) => guess.distanceKm === shortest);

		return closest.length === 1 ? closest[0].playerId : null;
	}

	private finish(): void {
		// Two paths lead here - the reveal-hold timer and running out of
		// questions - and they can both fire for the same game.
		if (this.finished) {
			return;
		}

		this.finished = true;

		this.eventbus.dispatch({
			event: { type: 'FINISH_GAME_ANNOUNCE_WINNER', payload: undefined },
		});
		this.eventbus.dispatch({
			event: { type: 'GAME_ENDED', payload: { gameId: this.ctx.id } },
		});
	}

	private broadcastScores(): void {
		this.sendMessage(
			'KARTENKUNDE_SCORES',
			this.players.all().map((player) => ({
				playerId: player.id,
				roundsWon: this.roundsWon.get(player.id) ?? 0,
			})),
		);
	}

	private currentQuestion(): KartenkundeQuestion {
		return this.questions[this.questionIndex];
	}

	private isRoundOpen(): boolean {
		return this.questionIndex >= 0 && !this.revealed;
	}

	private resetRound(): void {
		this.guesses = new Map();
		this.lockedIn = new Set();
		this.revealed = false;
	}

	public getSnapshot(): KartenkundeSnapshot | undefined {
		if (this.questions.length === 0 || this.questionIndex < 0) {
			return undefined;
		}

		return {
			questionNumber: this.questionIndex + 1,
			totalQuestions: this.questions.length,
			pointsToWin: this.pointsToWin,
			question: this.currentQuestion().question,
			lockedIn: [...this.lockedIn],
			scores: this.players.all().map((player) => ({
				playerId: player.id,
				roundsWon: this.roundsWon.get(player.id) ?? 0,
			})),
			// Only after the reveal - before that it would hand over the answer.
			lastResult: this.revealed ? this.lastResult : undefined,
		};
	}
}
