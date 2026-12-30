/** Die vier Eigenschaften einer Karte, jede mit drei Möglichkeiten. */
export const TRAITS = [
	{ key: 'shape', label: 'Form', options: ['Raute', 'Oval', 'Welle'] },
	{ key: 'color', label: 'Farbe', options: ['Rot', 'Blau', 'Orange'] },
	{ key: 'fill', label: 'Füllung', options: ['voll', 'gestreift', 'leer'] },
	{ key: 'count', label: 'Anzahl', options: ['1', '2', '3'] },
] as const;

export type Trait = (typeof TRAITS)[number]['key'];
/** Jede Eigenschaft als Nummer ihrer Möglichkeit, 0 bis 2. */
export type Card = Record<Trait, number>;
/** Wie sich eine Eigenschaft über drei Karten verhält. `mixed`: zwei gleich, eine anders. */
export type Match = 'same' | 'different' | 'mixed';

const THREE = [0, 1, 2];
export const DECK: Card[] = THREE.flatMap((shape) =>
	THREE.flatMap((color) =>
		THREE.flatMap((fill) => THREE.map((count) => ({ shape, color, fill, count }))),
	),
);

export const sameCard = (a: Card, b: Card) => TRAITS.every(({ key }) => a[key] === b[key]);

/** Das Urteil zu jeder Eigenschaft, in der Reihenfolge von `TRAITS`. */
export const compare = (cards: Card[]): Match[] =>
	TRAITS.map(({ key }) => {
		const kinds = new Set(cards.map((card) => card[key])).size;
		return kinds === 1 ? 'same' : kinds === 3 ? 'different' : 'mixed';
	});

export const isSet = (cards: Card[]) => cards.length === 3 && !compare(cards).includes('mixed');

/** Alle Sets auf dem Feld, jedes als drei Plätze in aufsteigender Reihenfolge. */
export function findSets(board: Card[]): number[][] {
	const sets: number[][] = [];
	for (let a = 0; a < board.length; a++)
		for (let b = a + 1; b < board.length; b++)
			for (let c = b + 1; c < board.length; c++)
				if (isSet([board[a], board[b], board[c]])) sets.push([a, b, c]);
	return sets;
}
