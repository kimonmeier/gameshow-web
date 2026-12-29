import type { PlayerId } from './index';

/** Welche Werte erlaubt sind. Daraus baut die App das Eingabefeld, und der Server prüft damit. */
export type Shape = { nullable?: boolean } & (
	| { type: 'number'; min?: number; max?: number; integer?: boolean; unit?: string }
	| { type: 'boolean' }
	| { type: 'text'; pattern?: string; secret?: boolean }
	| { type: 'choice'; options: { value: string; label: string }[] }
	/** Eine Person, die in einem Team sitzt. */
	| { type: 'player' }
	| { type: 'team' }
	| { type: 'object'; fields: { key: string; label: string; shape: Shape }[] }
	/** Mit `labels` hat die Liste genau so viele Einträge. */
	| { type: 'list'; item: Shape; labels?: string[]; unique?: boolean }
	/** Ein Wert pro Person, `{ [PlayerId]: Wert }`. Wer fehlt, hat keinen. */
	| { type: 'perPlayer'; item: Shape }
);

/** Ein Wert, den der Gamemaster in den Experten-Optionen lesen und ändern kann. */
export interface Value {
	label: string;
	help?: string;
	shape: Shape;
	get(): unknown;
	/** Bekommt nur Werte, die zu `shape` passen. Ein Fehler lehnt die Änderung ab. */
	set(value: any): void;
}

export const int = (min = 0, max = 9999): Shape => ({ type: 'number', min, max, integer: true });
export const num = (min?: number, max?: number, unit?: string): Shape => ({
	type: 'number',
	min,
	max,
	unit,
});
export const bool: Shape = { type: 'boolean' };
export const text: Shape = { type: 'text' };
export const player: Shape = { type: 'player' };
export const team: Shape = { type: 'team' };
export const orNone = (shape: Shape): Shape => ({ ...shape, nullable: true });
export const choice = (options: Record<string, string>): Shape => ({
	type: 'choice',
	options: Object.entries(options).map(([value, label]) => ({ value, label })),
});
export const object = (fields: Record<string, [label: string, shape: Shape]>): Shape => ({
	type: 'object',
	fields: Object.entries(fields).map(([key, [label, shape]]) => ({ key, label, shape })),
});
export const list = (item: Shape, labels?: string[]): Shape => ({ type: 'list', item, labels });
export const location = object({
	lat: ['Breite', num(-90, 90)],
	lng: ['Länge', num(-180, 180)],
});

export const value = <T>(
	label: string,
	shape: Shape,
	get: () => T,
	set: (value: T) => void,
	help?: string,
): Value => ({ label, shape, get, set, help });

/** Ein `Set` als Liste ohne Doppelte. */
export const setValue = <T>(label: string, item: Shape, set: Set<T>, help?: string): Value => ({
	label,
	help,
	shape: { type: 'list', item, unique: true },
	get: () => [...set],
	set: (items: T[]) => {
		set.clear();
		items.forEach((entry) => set.add(entry));
	},
});

/** Eine `Map` mit einem Wert pro Person. */
export const playerValue = <T>(
	label: string,
	item: Shape,
	map: Map<PlayerId, T>,
	help?: string,
): Value => ({
	label,
	help,
	shape: { type: 'perPlayer', item },
	get: () => Object.fromEntries(map),
	set: (entries: Record<PlayerId, T>) => {
		map.clear();
		for (const [id, entry] of Object.entries(entries)) map.set(id as PlayerId, entry as T);
	},
});

export interface Known {
	players: string[];
	teams: string[];
}

const isObject = (input: unknown): input is Record<string, unknown> =>
	typeof input === 'object' && input !== null && !Array.isArray(input);

/** Warum ein Wert nicht geht, oder `null`, wenn er passt. */
export function problemOf(
	shape: Shape,
	input: unknown,
	known: Known,
	where: string,
): string | null {
	if (input === null) return shape.nullable ? null : `${where} darf nicht leer sein.`;

	switch (shape.type) {
		case 'number': {
			const { min = -Infinity, max = Infinity } = shape;
			if (typeof input !== 'number' || !Number.isFinite(input))
				return `${where} muss eine Zahl sein.`;
			if (shape.integer && !Number.isInteger(input)) return `${where} muss eine ganze Zahl sein.`;
			if (input < min) return `${where} muss mindestens ${min} sein.`;
			return input > max ? `${where} darf höchstens ${max} sein.` : null;
		}
		case 'boolean':
			return typeof input === 'boolean' ? null : `${where} muss Ja oder Nein sein.`;
		case 'text':
			if (typeof input !== 'string' || input.length > 500)
				return `${where} ist kein gültiger Text.`;
			return shape.pattern && !new RegExp(shape.pattern).test(input)
				? `${where} hat nicht die richtige Form.`
				: null;
		case 'choice':
			return shape.options.some((option) => option.value === input)
				? null
				: `${where}: Diese Auswahl gibt es nicht.`;
		case 'player':
			return known.players.includes(input as string)
				? null
				: `${where}: Diese Person spielt gerade nicht mit.`;
		case 'team':
			return known.teams.includes(input as string) ? null : `${where}: Diese Seite gibt es nicht.`;
		case 'object': {
			if (!isObject(input)) return `${where} ist unvollständig.`;
			if (Object.keys(input).some((key) => !shape.fields.some((field) => field.key === key))) {
				return `${where} enthält ein unbekanntes Feld.`;
			}
			return first(shape.fields, ({ key, label, shape: field }) =>
				problemOf(field, input[key] ?? null, known, `${where}, ${label}`),
			);
		}
		case 'list': {
			if (!Array.isArray(input) || input.length > 1000) return `${where} ist keine gültige Liste.`;
			if (shape.labels && input.length !== shape.labels.length) {
				return `${where} braucht genau ${shape.labels.length} Einträge.`;
			}
			if (shape.unique && new Set(input.map((item) => JSON.stringify(item))).size < input.length) {
				return `${where} enthält etwas doppelt.`;
			}
			return first(input, (item, at) =>
				problemOf(
					shape.item,
					item,
					known,
					`${where}, ${shape.labels?.[at] ?? `Eintrag ${at + 1}`}`,
				),
			);
		}
		case 'perPlayer':
			if (!isObject(input)) return `${where} ist unvollständig.`;
			return first(
				Object.entries(input),
				([id, item]) =>
					problemOf({ type: 'player' }, id, known, where) ??
					problemOf(shape.item, item, known, where),
			);
	}
}

function first<T>(items: T[], check: (item: T, at: number) => string | null): string | null {
	for (const [at, item] of items.entries()) {
		const problem = check(item, at);
		if (problem) return problem;
	}
	return null;
}

/** Startwert, wenn in der App etwas Neues dazukommt. */
export function blank(shape: Shape, known: Known): unknown {
	if (shape.nullable) return null;
	switch (shape.type) {
		case 'number':
			return Math.min(Math.max(0, shape.min ?? 0), shape.max ?? 0);
		case 'boolean':
			return false;
		case 'text':
			return '';
		case 'choice':
			return shape.options[0]?.value ?? '';
		case 'player':
			return known.players[0] ?? '';
		case 'team':
			return known.teams[0] ?? '';
		case 'object':
			return Object.fromEntries(shape.fields.map((f) => [f.key, blank(f.shape, known)]));
		case 'list':
			return (shape.labels ?? []).map(() => blank(shape.item, known));
		case 'perPlayer':
			return {};
	}
}
