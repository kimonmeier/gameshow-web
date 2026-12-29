/** Der Server erzeugt beides beim Beitritt. Die Adresse baut jede App selbst. */
export interface CameraStream {
	id: string;
	password: string;
}

const HOST = 'https://vdo.ninja';
/** vdo.ninja selbst oder sein Ausweichserver, auf den es bei Störungen umleitet. */
export const isCameraHost = (origin: string) => /^https:\/\/([\w-]+\.)?vdo\.ninja$/.test(origin);

const link = (params: Record<string, string>) => `${HOST}/?${new URLSearchParams(params)}`;

/** Senden: startet Kamera und Übertragung ohne Klick. */
export const pushUrl = (stream: CameraStream, camera: string, microphone: string | null) =>
	link({
		push: stream.id,
		password: stream.password,
		webcam: '',
		autostart: '',
		cleanoutput: '',
		quality: '1',
		videodevice: camera,
		audiodevice: microphone ?? '0',
	});

/** Senden vom Handy (Raumkamera): Rückkamera, ohne Ton. */
export const phoneUrl = (stream: CameraStream) =>
	link({
		push: stream.id,
		password: stream.password,
		webcam: '',
		autostart: '',
		facing: 'environment',
		audiodevice: '0',
		quality: '2',
	});

/**
 * Ansehen. Jeder Zuschauer kostet den Sender Upload, darum bekommt nur die Bühne
 * (`sharp`) die volle Auflösung, alle anderen ein sparsames Bild.
 */
export const viewUrl = (stream: CameraStream, muted: boolean, sharp = false) =>
	link({
		view: stream.id,
		password: stream.password,
		cleanoutput: '',
		transparent: '',
		cover: '',
		autostart: '',
		...(sharp ? { videobitrate: '4000', scale: '100' } : { videobitrate: '600' }),
		...(muted && { noaudio: '' }),
	});

/**
 * Eigener Kamera-Link des Gamemasters, etwa aus OBS. Er landet als Rahmen auf der
 * Bühne, darum ist nur vdo.ninja erlaubt: Ein `javascript:`-Link liefe dort als Code.
 */
export function toCamLink(input: unknown): string | null {
	if (typeof input !== 'string') return null;

	try {
		const url = new URL(input.trim());
		return url.origin === HOST && !url.username ? url.href : null;
	} catch {
		return null;
	}
}

export function toCamEmbedUrl(input: unknown): string | null {
	const safe = toCamLink(input);
	if (!safe) return null;

	const url = new URL(safe);
	const params = 'cleanoutput&transparent&cover&autostart&videobitrate=6000';
	url.search = url.search ? `${url.search}&${params}` : `?${params}`;
	return url.href;
}
