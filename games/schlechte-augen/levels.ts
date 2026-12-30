/** Breite der Stufen in Pixeln. Am Anfang sind es zwei mal zwei Farbflecken. */
export const LEVELS = [2, 3, 4, 5, 6, 8, 10, 13, 17, 22, 28, 36, 46, 60, 80, 110, 1000];
/** Breite durch Höhe. */
export const RATIO = 4 / 3;
/** So weit wird das Bild während des Ratens scharf. Die letzte Stufe gehört zur Auflösung. */
export const LAST = LEVELS.length - 2;
