export interface Segment {
	/** Erzählung vor der Frage. */
	lead: string;
	question: string;
	answer: string;
	/** Warum man hier leicht hereinfällt. */
	trap: string;
}

/** Zerlegt «Erzählung {Frage | Lösung | Falle} Erzählung …». Text nach der letzten Frage fällt weg. */
export function parse(text: string): Segment[] {
	return [...text.matchAll(/([^{}]*)\{([^{}]*)\}/g)].map(([, lead, inner]) => {
		const [question = '', answer = '', trap = ''] = inner.split('|').map((part) => part.trim());
		return { lead: lead.trim(), question, answer, trap };
	});
}

export function problems(text: string): string[] {
	if ((text.match(/\{/g) ?? []).length !== (text.match(/\}/g) ?? []).length) {
		return ['Zu jeder { gehört eine }.'];
	}
	const segments = parse(text);
	if (!segments.length) return ['Es fehlt eine Frage in {geschweiften Klammern}.'];
	return segments.flatMap(({ question, answer }, at) =>
		question && answer ? [] : [`Frage ${at + 1} braucht Frage und Lösung, getrennt mit |.`],
	);
}

export const words = (text: string) => text.split(/\s+/).filter(Boolean);
