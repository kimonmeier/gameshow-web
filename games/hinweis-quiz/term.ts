export interface Hint {
	/** Worum es geht, etwa «Währung». Das sehen alle. */
	label: string;
	text: string;
	question: string;
	answer: string;
}

export const HINTS = [1, 2, 3, 4, 5, 6] as const;

/** Liest «Währung | Dollar | Frage | Antwort». */
export function parse(line: string): Hint | null {
	const parts = line.split('|').map((part) => part.trim());
	if (parts.length !== 4 || parts.some((part) => !part)) return null;
	const [label, text, question, answer] = parts;
	return { label, text, question, answer };
}
