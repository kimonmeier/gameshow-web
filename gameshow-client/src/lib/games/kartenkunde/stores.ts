import { writable, derived, type Readable } from 'svelte/store';
import type { PlayerId } from 'gameshow-lib/OpaqueTypes';
import type { GeoLocation } from 'gameshow-lib/models/GeoLocation';
import type {
	KartenkundeQuestion,
	KartenkundeRoundResult,
} from 'gameshow-lib/games/kartenkunde/KartenkundeQuestion';
import { leafletMarkers } from '$components/map/LeafletStore';

/** Question set the gamemaster configures before starting. */
export const kartenkundeQuestions = writable<KartenkundeQuestion[]>([]);
/** Rounds a player must win to take the game. */
export const kartenkundePointsToWin = writable<number>(3);

/** Text of the question currently on screen. */
export const currentQuestion = writable<string | null>(null);
export const currentQuestionNumber = writable<number>(0);
export const totalQuestions = writable<number>(0);

/** This client's own marker, before locking in. */
export const myGuess = writable<GeoLocation | null>(null);
/** Players who have placed a marker - positions stay secret until the reveal. */
export const playersWhoGuessed = writable<PlayerId[]>([]);
/** Players who have committed. */
export const playersLockedIn = writable<PlayerId[]>([]);

/** Set once the server reveals; null while a round is still running. */
export const roundResult = writable<KartenkundeRoundResult | null>(null);
export const roundsWon = writable<{ playerId: PlayerId; roundsWon: number }[]>([]);

/** The answer, shown on the gamemaster's map only. */
export const gamemasterAnswerPreview = writable<GeoLocation | null>(null);

/** True while players may still move and commit their marker. */
export const isRoundOpen: Readable<boolean> = derived(
	[currentQuestion, roundResult],
	([$currentQuestion, $roundResult]) => $currentQuestion != null && $roundResult == null,
);

/** Clears everything belonging to a single round. */
export function resetKartenkundeRound(): void {
	myGuess.set(null);
	playersWhoGuessed.set([]);
	playersLockedIn.set([]);
	roundResult.set(null);
	gamemasterAnswerPreview.set(null);
	leafletMarkers.clearMarker();
}
