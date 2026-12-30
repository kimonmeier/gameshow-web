/** So viele Wörter fehlen nach den ersten drei. */
export const GIVEN = 3;
export const WORDS = 16;

/** Wettstufen: von, bis und die Punkte, wenn es stimmt. */
export const BETS = [
	{ from: 0, to: 5, points: 3 },
	{ from: 6, to: 10, points: 4 },
	{ from: 11, to: WORDS, points: 5 },
];
export const hits = (bet: number, said: number) => said >= BETS[bet].from && said <= BETS[bet].to;
