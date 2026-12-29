/** Ein Feld im Formular des Gamemasters. */
export type Field = { key: string; label: string; help?: string } & (
	| { type: 'number'; default?: number; min?: number; max?: number; step?: number; unit?: string }
	| { type: 'boolean'; default?: boolean }
	/** Mit `long` mehrere Zeilen hoch, für Geschichten und Liedtexte. */
	| { type: 'text'; default?: string; placeholder?: string; optional?: boolean; long?: boolean }
	| { type: 'select'; default?: string; options: { value: string; label: string }[] }
	/** Mit `bounds` nur Orte in diesem Ausschnitt. */
	| { type: 'location'; bounds?: Bounds }
	/**
	 * Hochgeladenes Bild. Mit `tiles` zerschneidet die App es in tiles × tiles einzelne Dateien.
	 * Mit `levels` entsteht pro Stufe eine Datei, die so viele Pixel breit ist, von grob nach
	 * scharf. `ratio` ist Breite durch Höhe, sonst ist das Bild quadratisch.
	 */
	| { type: 'image'; tiles?: number; levels?: number[]; ratio?: number }
	| { type: 'list'; fields: Field[]; default?: Record<string, unknown>[]; min?: number }
);

/** Süd, West, Nord, Ost in Grad. */
export type Bounds = [south: number, west: number, north: number, east: number];

export type Location = { lat: number; lng: number };

export type SettingsResult = { settings: Record<string, unknown>; problems: string[] };

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

function empty(field: Field): unknown {
	switch (field.type) {
		case 'number':
			return field.default ?? field.min ?? 0;
		case 'boolean':
			return field.default ?? false;
		case 'text':
			return field.default ?? '';
		case 'select':
			return field.default ?? field.options[0]?.value;
		case 'list':
			return field.default ?? [];
		case 'location':
			return null;
		case 'image':
			return field.tiles || field.levels ? [] : '';
	}
}

/** Eine leere Zeile für eine Liste. */
export const emptyItem = (fields: Field[]): Record<string, unknown> =>
	Object.fromEntries(fields.map((field) => [field.key, empty(field)]));

/** Hochgeladene Bilder heissen `upload:<zufällig>`, mitgelieferte liegen in `secret/`. */
const IMAGE = /^(upload:[0-9a-f]{32}|secret\/[\w./-]+)$/;

/**
 * Bringt Einstellungen in die Form, die das Spiel erwartet: Unbekanntes fällt weg,
 * Fehlendes bekommt den Standardwert. Was unbrauchbar ist, steht in `problems`.
 */
export function readSettings(fields: Field[], input: unknown): SettingsResult {
	const problems: string[] = [];
	const settings = read(fields, isObject(input) ? input : {}, '', problems);
	return { settings, problems };
}

function read(
	fields: Field[],
	input: Record<string, unknown>,
	where: string,
	problems: string[],
): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	for (const field of fields) {
		const value = input[field.key] === undefined ? empty(field) : input[field.key];
		const complain = (text: string) => problems.push(`${where}${field.label}: ${text}`);
		result[field.key] = value;

		switch (field.type) {
			case 'number':
				if (typeof value !== 'number' || !Number.isFinite(value)) complain('keine Zahl');
				else if (field.min !== undefined && value < field.min) complain(`mindestens ${field.min}`);
				else if (field.max !== undefined && value > field.max) complain(`höchstens ${field.max}`);
				break;
			case 'boolean':
				if (typeof value !== 'boolean') complain('nur ja oder nein');
				break;
			case 'text':
				if (typeof value !== 'string' || (!field.optional && !value.trim())) complain('fehlt');
				break;
			case 'select':
				if (!field.options.some((option) => option.value === value)) complain('unbekannte Auswahl');
				break;
			case 'location':
				if (
					!isObject(value) ||
					!Number.isFinite(value.lat) ||
					!Number.isFinite(value.lng) ||
					Math.abs(value.lat as number) > 90 ||
					Math.abs(value.lng as number) > 180
				)
					complain('kein Ort gewählt');
				else if (field.bounds) {
					const [south, west, north, east] = field.bounds;
					const { lat, lng } = value as Location;
					if (lat < south || lat > north || lng < west || lng > east)
						complain('liegt ausserhalb der Karte');
				}
				break;
			case 'image': {
				const files = field.tiles || field.levels ? value : [value];
				const count = field.levels?.length ?? (field.tiles ? field.tiles ** 2 : 1);
				if (
					!Array.isArray(files) ||
					files.length !== count ||
					!files.every((file) => typeof file === 'string' && IMAGE.test(file))
				)
					complain('kein Bild gewählt');
				break;
			}
			case 'list':
				if (!Array.isArray(value)) {
					complain('keine Liste');
					break;
				}
				if (value.length < (field.min ?? 0)) complain(`mindestens ${field.min} Einträge`);
				result[field.key] = value.map((item, index) =>
					read(field.fields, isObject(item) ? item : {}, `${field.label} ${index + 1}, `, problems),
				);
		}
	}

	return result;
}
