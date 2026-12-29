import type { PlayerId } from 'gameshow-sdk';

export interface Buzz {
	player: PlayerId;
	/** Ankunft auf dem Server, in ms auf der Server-Uhr. */
	arrivedAt: number;
	/** Median der letzten Laufzeiten hin und zurück, vom Server gemessen. */
	roundTrip: number;
}

/** Mehr Ausgleich gibt es nicht. So lohnt es sich nicht, die eigene Leitung künstlich zu bremsen. */
const MAX_CREDIT_MS = 100;
/** So lange wartet der Server nach dem ersten Buzz auf Spieler mit langsamer Leitung. */
export const WAIT_MS = 100;
/** So schnell reagiert niemand auf etwas Neues. */
const HUMAN_MS = 100;

export const fairTime = (buzz: Buzz) => buzz.arrivedAt - Math.min(buzz.roundTrip, MAX_CREDIT_MS);

/** Wer war zuerst? Eine Zeitangabe des Spielers kommt absichtlich nicht vor. */
export const inOrder = (buzzes: Buzz[]): Buzz[] =>
	[...buzzes].sort((a, b) => fairTime(a) - fairTime(b));

/** Einmal kann es die Reaktion auf den vorigen Buchstaben sein, mehrmals nicht. */
export const tooFast = (buzz: Buzz, shownAt: number) => fairTime(buzz) - shownAt < HUMAN_MS;

export function median(values: number[]): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}
