import { desktop } from './desktop';

/**
 * In der App bleibt der Platz auch nach einem Neustart. Im Browser gilt er pro
 * Tab, sonst sässen zwei Tabs auf demselben Platz.
 */
const store = () => (desktop ? localStorage : sessionStorage);

export function remember(key: string, value: unknown, forever = false): void {
	const target = forever ? localStorage : store();
	if (value === null || value === undefined) target.removeItem(`gameshow.${key}`);
	else target.setItem(`gameshow.${key}`, JSON.stringify(value));
}

export function recall<T>(key: string, fallback: T, forever = false): T {
	try {
		const text = (forever ? localStorage : store()).getItem(`gameshow.${key}`);
		return text === null ? fallback : (JSON.parse(text) as T);
	} catch {
		return fallback;
	}
}
