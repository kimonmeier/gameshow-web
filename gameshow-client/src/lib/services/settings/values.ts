/**
 * Readers for values that came out of a settings file.
 *
 * Everything here is defensive on purpose: an import file is hand-editable, so
 * any field can be missing, of the wrong type, or nonsense. Each reader returns
 * `undefined` rather than throwing, so the caller can report exactly which
 * field it had to skip and still keep the rest of the import.
 */

export function asRecord(value: unknown): Record<string, unknown> | undefined {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return undefined;
	}

	return value as Record<string, unknown>;
}

export function readString(source: Record<string, unknown>, key: string): string | undefined {
	const value = source[key];
	return typeof value === 'string' ? value : undefined;
}

export function readNumber(source: Record<string, unknown>, key: string): number | undefined {
	const value = source[key];
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** A whole number of at least `min` - card counts, rounds, win targets. */
export function readCount(
	source: Record<string, unknown>,
	key: string,
	min = 1
): number | undefined {
	const value = readNumber(source, key);

	if (value === undefined || !Number.isInteger(value) || value < min) {
		return undefined;
	}

	return value;
}

export function readArray(source: Record<string, unknown>, key: string): unknown[] | undefined {
	const value = source[key];
	return Array.isArray(value) ? value : undefined;
}
