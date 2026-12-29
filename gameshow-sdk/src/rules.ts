const WORDS = [
	'null',
	'1',
	'zwei',
	'drei',
	'vier',
	'fünf',
	'sechs',
	'sieben',
	'acht',
	'neun',
	'zehn',
	'elf',
	'zwölf',
];

/**
 * Setzt Einstellungen in einen Text ein, damit die Regeln immer zum Spiel passen:
 * `[toWin|Punkt|Punkte]` wird «fünf Punkte», `[rating=middle: Satz.]` steht nur da,
 * wenn die Einstellung so gewählt ist.
 */
export function fillText(text: string, settings: Record<string, unknown>, inWords = false): string {
	return text
		.replace(/\s*\[(\w+)=(\w+): ([^\]]*)\]/g, (_, key: string, value: string, sentence: string) =>
			String(settings[key]) === value ? ` ${sentence}` : '',
		)
		.replace(/\[(\w+)(?:\|([^|\]]*)\|([^\]]*))?\]/g, (whole, key: string, one = '', many = '') => {
			const value = settings[key];
			if (typeof value !== 'number') return whole;
			const number = (inWords && WORDS[value]) || String(value).replace('.', ',');
			return `${number} ${value === 1 ? one : many}`.trim();
		})
		.trim();
}

/**
 * Vorlesetext für diese Besetzung. Sätze in {geschweiften Klammern} gelten nur im Team.
 * Bei 1 gegen 1 fallen sie weg, oder mit `{Text im Team // Text allein}` steht dort der zweite.
 */
export function rulesText(
	markdown: string,
	teamPlay: boolean,
	settings: Record<string, unknown> = {},
): string {
	return fillText(
		markdown.replace(/(\s*)\{([^}]*)\}/g, (_, space: string, content: string) => {
			const [team, alone = ''] = content.split(' // ');
			const text = teamPlay ? team : alone;
			return text && space + text;
		}),
		settings,
		true,
	);
}
