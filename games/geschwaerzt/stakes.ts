export const MAX_WORDS = 3;
/** Punkte für beide Seiten bei so vielen geschwärzten Wörtern. */
export const stakes = (count: number) => ({ right: count, wrong: MAX_WORDS + 1 - count });
