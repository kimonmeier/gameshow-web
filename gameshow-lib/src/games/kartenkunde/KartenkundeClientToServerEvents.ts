import type { GeoLocation } from '../../models/GeoLocation';
import type { KartenkundeQuestion } from './KartenkundeQuestion';

/// These events are sent by the client and executed on the server
export interface KartenkundeClientToServerEvents {
	/// Start the game with the gamemaster's question set
	/// @param questions - Questions and their correct locations
	/// @param pointsToWin - Rounds a player must win to take the game
	KARTENKUNDE_START: (questions: KartenkundeQuestion[], pointsToWin: number) => void;

	/// Move on to the next question
	KARTENKUNDE_NEXT_QUESTION: () => void;

	/// A player moves their marker. Sending it again before locking in replaces
	/// the previous guess.
	/// @param location - Where the player currently points
	KARTENKUNDE_PLACE_GUESS: (location: GeoLocation) => void;

	/// A player commits to their current marker position
	KARTENKUNDE_LOCK_IN: () => void;

	/// Reveal the correct location and score the round
	KARTENKUNDE_REVEAL: () => void;
}
