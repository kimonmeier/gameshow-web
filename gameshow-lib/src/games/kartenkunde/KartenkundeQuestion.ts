import type { GeoLocation } from '../../models/GeoLocation';

/** A question plus its correct location, as the gamemaster configures it. */
export type KartenkundeQuestion = {
	id: string;
	question: string;
	location: GeoLocation;
};

/** One player's guess, revealed only after everyone has locked in. */
export type KartenkundeGuess = {
	playerId: string;
	location: GeoLocation;
	/** Great-circle distance from the correct location, in kilometres. */
	distanceKm: number;
};

/** The outcome of one question. */
export type KartenkundeRoundResult = {
	questionId: string;
	question: string;
	correctLocation: GeoLocation;
	guesses: KartenkundeGuess[];
	/** Closest player, or null when nobody guessed or it was an exact tie. */
	winnerId: string | null;
};
