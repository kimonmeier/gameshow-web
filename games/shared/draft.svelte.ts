/**
 * Ein Textfeld, das sich ein Team teilt. Eigene Eingaben erscheinen sofort. Was der Partner
 * schreibt, ersetzt den Text, sobald der Server es schickt.
 */
export function useDraft(current: () => string, send: (text: string) => void) {
	let text = $state(current());
	let known = current();
	/** Abgeschickt, aber noch nicht vom Server bestätigt. */
	let sent: string[] = [];

	$effect(() => {
		const now = current();
		if (now === known) return;
		known = now;
		const echo = sent.indexOf(now);
		if (echo < 0) text = now;
		sent = echo < 0 ? [] : sent.slice(echo + 1);
	});

	return {
		get text() {
			return text;
		},
		set text(next: string) {
			text = next;
			sent.push(next);
			send(next);
		},
	};
}
