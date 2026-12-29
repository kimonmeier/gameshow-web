import { contextBridge, ipcRenderer } from 'electron';

const listen =
	(channel: string) =>
	(listener: (value: any) => void): (() => void) => {
		const handler = (_event: unknown, value: unknown) => listener(value);
		ipcRenderer.on(channel, handler);
		return () => ipcRenderer.off(channel, handler);
	};
const version = process.argv.find((arg) => arg.startsWith('--gameshow-version='))?.split('=')[1];

/** Schmale Brücke. Die Form steht in gameshow-client/src/lib/desktop.ts. */
contextBridge.exposeInMainWorld('gameshow', {
	version: version ?? '',
	loadGame: (server: string, hash: string) => ipcRenderer.invoke('load-game', server, hash),
	startCamera: (url: string) => ipcRenderer.send('camera-start', url),
	stopCamera: () => ipcRenderer.send('camera-stop'),
	onCamera: listen('camera'),
	guard: (open: boolean, fullscreen: boolean, mayStream: boolean) =>
		ipcRenderer.send('guard', open, fullscreen, mayStream),
	onAway: listen('away'),
	setLive: (live: boolean) => ipcRenderer.send('live', live),
	onUpdate: listen('update'),
	updateNow: () => ipcRenderer.invoke('update-now'),
	installUpdate: () => ipcRenderer.send('update-install'),
	getBeta: () => ipcRenderer.invoke('update-beta'),
	setBeta: (beta: boolean) => ipcRenderer.send('update-set-beta', beta),
	startLocalServer: () => ipcRenderer.invoke('server-start'),
	stopLocalServer: () => ipcRenderer.send('server-stop'),
});

addEventListener('error', ({ message }) => ipcRenderer.send('app-error', message));
addEventListener('unhandledrejection', ({ reason }) =>
	ipcRenderer.send('app-error', String((reason as Error)?.message ?? reason)),
);
