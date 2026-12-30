import { session } from '../session.svelte';

export interface ImageOptions {
	/** Zerschneidet das Bild in tiles × tiles Teile. */
	tiles?: number;
	/** Eine Datei pro Stufe, so viele Pixel breit. */
	levels?: number[];
	/** Breite durch Höhe. */
	ratio?: number;
}

const MAX_WIDTH = 1000;

const canvasOf = (width: number, height: number) => {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width));
	canvas.height = Math.max(1, Math.round(height));
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	return { canvas, context };
};
const toBlob = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Bild unlesbar'))),
			// Bei wenigen Pixeln muss jede Farbe genau stimmen.
			canvas.width < 100 ? 'image/png' : 'image/webp',
			0.9,
		),
	);
const upload = async (canvas: HTMLCanvasElement) =>
	((await session.upload('/api/bilder', await toBlob(canvas))) as { path: string }).path;

/** Verkleinert in Hälften, damit jeder Pixel wirklich der Durchschnitt seiner Fläche ist. */
function shrink(source: HTMLCanvasElement, width: number): HTMLCanvasElement {
	let current = source;
	while (current.width > width) {
		const next = canvasOf(
			Math.max(width, current.width / 2),
			(Math.max(width, current.width / 2) * source.height) / source.width,
		);
		next.context.drawImage(current, 0, 0, next.canvas.width, next.canvas.height);
		current = next.canvas;
	}
	return current;
}

/**
 * Lädt ein Bild zugeschnitten hoch. Teile und Stufen entstehen schon hier: So verlässt
 * während der Runde immer nur das den Server, was gerade zu sehen sein darf.
 */
export async function uploadImage(
	file: File,
	{ tiles = 1, levels, ratio = 1 }: ImageOptions = {},
): Promise<string | string[]> {
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error(`${file.name} ist kein lesbares Bild.`);
	});
	const width = Math.min(bitmap.width, bitmap.height * ratio);
	const height = width / ratio;
	const left = (bitmap.width - width) / 2;
	// Bei Hochformat sitzt das Gesicht meist im oberen Drittel.
	const top = (bitmap.height - height) / 3;
	const full = canvasOf(Math.min(width, MAX_WIDTH), Math.min(width, MAX_WIDTH) / ratio);
	full.context.drawImage(
		bitmap,
		left,
		top,
		width,
		height,
		0,
		0,
		full.canvas.width,
		full.canvas.height,
	);

	if (levels) {
		bitmap.close();
		return Promise.all(levels.map((level) => upload(shrink(full.canvas, level))));
	}

	const step = width / tiles;
	const size = Math.min(width, MAX_WIDTH) / tiles;
	const parts = await Promise.all(
		Array.from({ length: tiles * tiles }, (_, at) => {
			const part = canvasOf(size, size / ratio);
			part.context.drawImage(
				bitmap,
				left + (at % tiles) * step,
				top + (Math.floor(at / tiles) * step) / ratio,
				step,
				step / ratio,
				0,
				0,
				part.canvas.width,
				part.canvas.height,
			);
			return upload(part.canvas);
		}),
	);
	bitmap.close();
	return tiles === 1 ? parts[0] : parts;
}

/** Vorschau eines hochgeladenen Bildes. Mitgelieferte Bilder gibt der Server nicht heraus. */
export const previewUrl = (path: string) =>
	path.startsWith('upload:') ? `${session.server}/bilder/${path.slice(7)}` : null;
