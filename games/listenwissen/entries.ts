export interface Entry {
	name: string;
	/** Was auch gilt, nur für den Gamemaster. */
	also: string;
}

/** Eine Zeile pro Eintrag, in Klammern steht, was auch gilt: «Niederlande (Holland)». */
export const parse = (text: string): Entry[] =>
	text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const [, name, also = ''] = line.match(/^(.*?)\s*(?:\(([^()]*)\))?$/)!;
			return { name, also };
		});
