import { join } from 'node:path';
import { isCameraHost } from 'gameshow-lib/camera';
import type { CameraStatus } from 'gameshow-lib/protocol';
import { BrowserWindow, ipcMain, session } from 'electron';
import { UI_ORIGIN } from './protocol';

const originOf = (address: string) => {
	try {
		const url = new URL(address);
		return `${url.protocol}//${url.host}`;
	} catch {
		return '';
	}
};

const allowed = (address: string) => {
	const origin = originOf(address);
	return origin === UI_ORIGIN || isCameraHost(origin);
};

/** Kamera und Mikrofon nur für die App und vdo.ninja, alles andere wird abgelehnt. */
export function allowCamera(): void {
	session.defaultSession.setPermissionRequestHandler((_contents, permission, answer, details) =>
		answer(
			(permission === 'media' && allowed(details.requestingUrl)) ||
				(permission === 'clipboard-sanitized-write' &&
					originOf(details.requestingUrl) === UI_ORIGIN),
		),
	);
	session.defaultSession.setPermissionCheckHandler(
		(_contents, permission, origin) => permission === 'media' && allowed(origin),
	);
}

let camera: BrowserWindow | null = null;
let report: (status: CameraStatus) => void = () => undefined;

ipcMain.on('camera-status', (event, status: CameraStatus) => {
	if (event.sender === camera?.webContents && event.senderFrame === camera.webContents.mainFrame) {
		report(status);
	}
});

/** Unsichtbares Fenster: Die Kamera läuft weiter, auch wenn die Oberfläche neu lädt. */
export function openCamera(path: string, onStatus: (status: CameraStatus) => void): void {
	closeCamera();
	const url = new URL(path, UI_ORIGIN);
	if (url.pathname !== '/kamera.html' || originOf(url.href) !== UI_ORIGIN) return;

	report = onStatus;
	camera = new BrowserWindow({
		show: false,
		width: 660,
		height: 400,
		webPreferences: {
			preload: join(import.meta.dirname, 'camera.cjs'),
			sandbox: true,
			contextIsolation: true,
			backgroundThrottling: false,
		},
	});
	camera.webContents.setAudioMuted(true);
	camera.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	camera.webContents.on('render-process-gone', () => onStatus('failed'));
	void camera.loadURL(url.href);
}

export function closeCamera(): void {
	camera?.destroy();
	camera = null;
}
