import { writable } from 'svelte/store';

/**
 * The win target the gamemaster typed in, before the show is started.
 *
 * Deliberately separate from `maxPointsToWin` in GameStore: that one only
 * holds what the server confirmed on START_SHOW, so it is still 0 while the
 * gamemaster is setting the show up - exactly when the export is most useful.
 */
export const pointsToWin = writable<number>(5);
