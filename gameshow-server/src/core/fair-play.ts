import type { Light, Signal } from 'gameshow-lib/protocol';

/**
 * Ampel für eine Person in einer Runde. Nur ein Hinweis an den Gamemaster:
 * Die App zieht nie selbst Punkte ab und wirft niemanden raus.
 */
export function light(signals: Pick<Signal, 'kind' | 'ms'>[], answeredCorrectly: boolean): Light {
	// Ein kurzer Fokusverlust ist normal, etwa durch eine Windows-Meldung.
	const real = signals.filter((s) => s.kind !== 'left-window' || (s.ms ?? 0) >= 1000);
	const kinds = new Set(real.map((s) => s.kind));

	if (kinds.size === 0) return 'green';

	const lookedUp = kinds.has('left-window') && answeredCorrectly;
	return lookedUp || kinds.has('pasted') || kinds.size >= 2 ? 'red' : 'yellow';
}
