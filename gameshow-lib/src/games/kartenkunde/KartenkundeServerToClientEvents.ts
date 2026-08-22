import type { PlayerId } from '../../OpaqueTypes';
import type { GeoLocation } from '../../models/GeoLocation';
import type { KartenkundeRoundResult } from './KartenkundeQuestion';

/// These events are sent by the server and executed on the client
export interface KartenkundeServerToClientEvents {
	/// The game has begun
	/// @param pointsToWin - Rounds a player must win to take the game
	/// @param totalQuestions - How many questions the gamemaster loaded
	KARTENKUNDE_STARTED: (pointsToWin: number, totalQuestions: number) => void;

	/// A new question is on screen. The correct location is deliberately absent:
	/// it is only sent at reveal, so it cannot be read out of the client.
	/// @param question - The question text
	/// @param questionNumber - 1-based index of this question
	KARTENKUNDE_QUESTION_SHOWN: (question: string, questionNumber: number) => void;

	/// A player has placed a marker. The position is withheld until the reveal
	/// so players cannot copy each other.
	/// @param playerId - Who placed it
	KARTENKUNDE_GUESS_PLACED: (playerId: PlayerId) => void;

	/// A player has committed to their guess
	/// @param playerId - Who locked in
	KARTENKUNDE_LOCKED_IN: (playerId: PlayerId) => void;

	/// The answer, everyone's guesses and who was closest
	/// @param result - Correct location, all guesses with distances, and the winner
	KARTENKUNDE_REVEALED: (result: KartenkundeRoundResult) => void;

	/// Where the round wins currently stand
	/// @param scores - Rounds won, per player
	KARTENKUNDE_SCORES: (scores: { playerId: PlayerId; roundsWon: number }[]) => void;

	/// The gamemaster's marker preview, sent only to the gamemaster panel
	/// @param location - The correct location for the running question
	KARTENKUNDE_ANSWER_PREVIEW: (location: GeoLocation) => void;
}
