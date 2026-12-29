import { pushUrl, type CameraStream } from 'gameshow-lib/camera';
import type { CameraStatus } from 'gameshow-lib/protocol';
import { desktop } from './desktop';
import { recall, remember } from './memory';
import { session } from './session.svelte';

export interface DeviceChoice {
	camera: string | null;
	microphone: string | null;
}

export const choice = $state<DeviceChoice>(
	recall('kamera', { camera: null, microphone: null }, true),
);
export const saveChoice = () => remember('kamera', { ...choice }, true);
export const own = $state<{ status: CameraStatus }>({ status: 'none' });

let frame: HTMLIFrameElement | null = null;
let forget: (() => void) | null = null;

function report(status: CameraStatus) {
	own.status = status;
	session.report({ kind: 'camera', status });
}

/** Sendet das eigene Bild: in der App aus einem unsichtbaren Fenster, im Browser aus der Seite. */
export function startCamera(stream: CameraStream): void {
	stopCamera();
	if (!choice.camera) return report('none');

	const src = `${desktop ? '' : location.origin}/kamera.html?${new URLSearchParams({
		src: pushUrl(stream, choice.camera, choice.microphone),
		kamera: choice.camera,
	})}`;

	if (desktop) {
		forget = desktop.onCamera(report);
		desktop.startCamera(src);
		return;
	}

	const listen = (event: MessageEvent) => {
		if (event.source === frame?.contentWindow && event.data?.kamera) report(event.data.kamera);
	};
	addEventListener('message', listen);
	forget = () => removeEventListener('message', listen);
	frame = document.createElement('iframe');
	frame.allow = 'camera; microphone; autoplay';
	frame.src = src;
	Object.assign(frame.style, {
		position: 'fixed',
		width: '2px',
		height: '2px',
		opacity: '0',
		pointerEvents: 'none',
		border: '0',
	});
	document.body.append(frame);
}

export function stopCamera(): void {
	forget?.();
	forget = null;
	frame?.remove();
	frame = null;
	desktop?.stopCamera();
	own.status = 'none';
}
