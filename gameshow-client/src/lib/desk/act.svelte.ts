import type { DeskAction } from 'gameshow-lib/protocol';
import { session } from '../session.svelte';

export const notice = $state({ text: '', bad: false });
let timer: ReturnType<typeof setTimeout>;

/** Kurze Meldung unten am Rand. */
export function say(text: string, bad = false): void {
	notice.text = text;
	notice.bad = bad;
	clearTimeout(timer);
	timer = setTimeout(() => (notice.text = ''), bad ? 7_000 : 3_000);
}

/** Führt eine Aktion aus und zeigt den Grund, wenn sie nicht geht. */
export async function act(action: DeskAction): Promise<boolean> {
	const result = await session.desk(action);
	if (!result.ok) say(result.error, true);
	return result.ok;
}
