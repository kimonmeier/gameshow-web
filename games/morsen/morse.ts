/** Internationales Morsealphabet. */
export const CODE: Record<string, string> = {
	A: '.-',
	B: '-...',
	C: '-.-.',
	D: '-..',
	E: '.',
	F: '..-.',
	G: '--.',
	H: '....',
	I: '..',
	J: '.---',
	K: '-.-',
	L: '.-..',
	M: '--',
	N: '-.',
	O: '---',
	P: '.--.',
	Q: '--.-',
	R: '.-.',
	S: '...',
	T: '-',
	U: '..-',
	V: '...-',
	W: '.--',
	X: '-..-',
	Y: '-.--',
	Z: '--..',
};

export const encode = (word: string) => [...word.toUpperCase()].map((letter) => CODE[letter]);

export interface Beep {
	/** Sekunden ab dem Anfang. */
	at: number;
	length: number;
	letter: number;
}

/**
 * Wann es piept. Ein Strich ist drei Punkte lang. Zwischen Buchstaben liegen sechs statt
 * drei Punkte, damit Ungeübte mitschreiben können.
 */
export function beeps(codes: string[], unit: number): Beep[] {
	const list: Beep[] = [];
	let at = 0;
	codes.forEach((code, letter) => {
		for (const sign of code) {
			const length = (sign === '-' ? 3 : 1) * unit;
			list.push({ at, length, letter });
			at += length + unit;
		}
		at += 5 * unit;
	});
	return list;
}
