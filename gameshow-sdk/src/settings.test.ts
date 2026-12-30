import { describe, expect, it } from 'vitest';
import { emptyItem, readSettings, type Field } from './settings';

const image = (letter: string) => `upload:${letter.repeat(32)}`;
const problems = (field: Field, value: unknown) => readSettings([field], { bild: value }).problems;

describe('Bilder in den Einstellungen', () => {
	it('braucht genau eine Datei pro Stufe', () => {
		const field: Field = { key: 'bild', label: 'Bild', type: 'image', levels: [2, 8, 800] };
		expect(emptyItem([field])).toEqual({ bild: [] });
		expect(problems(field, [image('a'), image('b'), image('c')])).toEqual([]);
		expect(problems(field, [image('a')])).toEqual(['Bild: kein Bild gewählt']);
		expect(problems(field, image('a'))).toEqual(['Bild: kein Bild gewählt']);
	});

	it('nimmt weiterhin einzelne und zerschnittene Bilder', () => {
		expect(problems({ key: 'bild', label: 'Bild', type: 'image' }, image('a'))).toEqual([]);
		expect(
			problems(
				{ key: 'bild', label: 'Bild', type: 'image', tiles: 2 },
				[...'abcd'].map((letter) => image(letter)),
			),
		).toEqual([]);
	});
});
