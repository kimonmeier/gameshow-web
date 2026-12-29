import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { allowCamera, closeCamera, openCamera } from './camera';
import { reportError, startErrorReports } from './errors';
import { createGameCache } from './games';
import { startLocalServer, stopLocalServer } from './local-server';
import { registerScheme, serveApp, UI_ORIGIN } from './protocol';
import { createGuard } from './round-guard';
import { readSettings, writeSettings } from './settings';
import { createUpdater } from './updater';

// Eigenes Profil, damit auf einem PC mehrere Fenster mit eigenem Platz laufen: --profil=anna
const profile = app.commandLine.getSwitchValue('profil').replace(/[^\w-]/g, '');
if (profile) app.setPath('userData', join(app.getPath('appData'), 'Gameshow-Profile', profile));

// Die Bühne und verdeckte Kamera-Fenster dürfen im Hintergrund nicht einfrieren.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

startErrorReports();
registerScheme();

const here = import.meta.dirname;
let window: BrowserWindow | null = null;
let live = false;

const send = (channel: string, ...args: unknown[]) => window?.webContents.send(channel, ...args);

function createWindow(): BrowserWindow {
	const created = new BrowserWindow({
		width: 1440,
		height: 900,
		minWidth: 980,
		minHeight: 620,
		backgroundColor: '#0f0d17',
		show: false,
		webPreferences: {
			preload: join(here, 'app.cjs'),
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
			backgroundThrottling: false,
			additionalArguments: [`--gameshow-version=${app.getVersion()}`],
		},
	});

	created.once('ready-to-show', () => created.show());
	// Links öffnen im normalen Browser, nie im App-Fenster.
	created.webContents.setWindowOpenHandler(({ url }) => {
		if (url.startsWith('https://')) void shell.openExternal(url);
		return { action: 'deny' };
	});
	created.webContents.on('will-navigate', (event) => {
		if (!event.url.startsWith(`${UI_ORIGIN}/`)) event.preventDefault();
	});
	created.webContents.on('render-process-gone', (_event, { reason }) => {
		reportError(new Error(`Oberfläche beendet: ${reason}`));
		if (reason !== 'clean-exit') created.webContents.reload();
	});
	// Mitten in der Show geht das Fenster nicht aus Versehen zu.
	created.on('close', (event) => {
		if (!live) return;
		const choice = dialog.showMessageBoxSync(created, {
			type: 'question',
			message: 'Die Show läuft noch. Wirklich schliessen?',
			detail: 'Dein Platz bleibt reserviert.',
			buttons: ['Offen lassen', 'Schliessen'],
			defaultId: 0,
			cancelId: 0,
		});
		if (choice === 0) event.preventDefault();
	});
	created.on('closed', () => {
		window = null;
		closeCamera();
		app.quit();
	});
	created.webContents.on('before-input-event', (event, input) => {
		if (input.type !== 'keyDown') return;
		if (input.key === 'F11') {
			created.setFullScreen(!created.isFullScreen());
			event.preventDefault();
		}
		if (input.key === 'F12' && !app.isPackaged) created.webContents.toggleDevTools();
	});
	void created.loadURL(`${UI_ORIGIN}/`);
	return created;
}

function start(): void {
	app.setAppUserModelId('ch.gameshow.desktop');
	Menu.setApplicationMenu(null);
	allowCamera();

	const cache = createGameCache(join(app.getPath('userData'), 'spiele'));
	serveApp(cache.read);
	window = createWindow();

	const guard = createGuard(window, (away) => send('away', away));
	const updater = createUpdater({
		isLive: () => live,
		beta: readSettings().beta === true,
		notify: (update) => send('update', update),
	});

	/** Nur die eigene Oberfläche darf die Brücke benutzen, nie ein eingebetteter Rahmen. */
	const trusted = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) =>
		event.senderFrame === window?.webContents.mainFrame &&
		!!event.senderFrame?.url.startsWith(`${UI_ORIGIN}/`);
	const on = (channel: string, run: (...args: any[]) => void) =>
		ipcMain.on(channel, (event, ...args) => {
			if (trusted(event)) run(...args);
		});
	const handle = (channel: string, run: (...args: any[]) => unknown) =>
		ipcMain.handle(channel, (event, ...args) => {
			if (!trusted(event)) throw new Error('Nicht erlaubt.');
			return run(...args);
		});

	handle('load-game', (server: string, hash: string) => cache.load(server, hash));
	on('camera-start', (url: string) => openCamera(url, (status) => send('camera', status)));
	on('camera-stop', closeCamera);
	on('guard', (open: boolean, fullscreen: boolean, mayStream: boolean) =>
		guard(open, fullscreen, mayStream),
	);
	on('live', (next: boolean) => (live = next));
	handle('update-now', updater.now);
	on('update-install', updater.install);
	handle('update-beta', () => readSettings().beta === true);
	on('update-set-beta', (beta: boolean) => {
		writeSettings({ beta });
		updater.setBeta(beta);
	});
	handle('server-start', () =>
		startLocalServer(
			join(app.getPath('userData'), 'server'),
			randomBytes(12).toString('base64url'),
		),
	);
	on('server-stop', stopLocalServer);
	ipcMain.on('app-error', (event, message: string) => {
		if (trusted(event)) reportError(new Error(String(message).slice(0, 500)));
	});

	app.on('window-all-closed', () => app.quit());
	// Der eigene Server speichert zu Ende, bevor die App zugeht.
	let stopped = false;
	app.on('before-quit', (event) => {
		if (stopped) return;
		event.preventDefault();
		void stopLocalServer().finally(() => {
			stopped = true;
			app.quit();
		});
	});
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on('second-instance', () => {
		if (window?.isMinimized()) window.restore();
		window?.focus();
	});

	// Nicht mit await: Electron meldet sich erst bereit, wenn diese Datei fertig geladen ist.
	void app.whenReady().then(start);
}
