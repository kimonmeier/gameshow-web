import { session } from '../session.svelte';

const toBlob = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Bild unlesbar'))),
			'image/webp',
			0.9,
		),
	);

/**
 * Lädt ein Bild hoch, quadratisch zugeschnitten. Mit `tiles` wird es hier schon
 * zerschnitten: So verlässt während der Runde immer nur ein Teil den Server.
 */
export async function uploadImage(file: File, tiles = 1): Promise<string | string[]> {
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error(`${file.name} ist kein lesbares Bild.`);
	});
	const side = Math.min(bitmap.width, bitmap.height);
	const left = (bitmap.width - side) / 2;
	// Bei Hochformat sitzt das Gesicht meist im oberen Drittel.
	const top = (bitmap.height - side) / 3;
	const size = Math.round(Math.min(side, 1000) / tiles);

	const parts = await Promise.all(
		Array.from({ length: tiles * tiles }, async (_, at) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;
			const step = side / tiles;
			canvas
				.getContext('2d')!
				.drawImage(
					bitmap,
					left + (at % tiles) * step,
					top + Math.floor(at / tiles) * step,
					step,
					step,
					0,
					0,
					size,
					size,
				);
			return ((await session.upload('/api/bilder', await toBlob(canvas))) as { path: string }).path;
		}),
	);
	bitmap.close();
	return tiles === 1 ? parts[0] : parts;
}

/** Vorschau eines hochgeladenen Bildes. Mitgelieferte Bilder gibt der Server nicht heraus. */
export const previewUrl = (path: string) =>
	path.startsWith('upload:') ? `${session.server}/bilder/${path.slice(7)}` : null;
