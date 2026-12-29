import electronUpdater from 'electron-updater';
import { app } from 'electron';

const { autoUpdater } = electronUpdater;
const HALF_HOUR = 30 * 60 * 1000;

export interface Update {
	version: string;
	ready: boolean;
	percent: number;
}

/** Sucht im Hintergrund, nie während einer Show. Beim Beenden installiert sich die neue Version. */
export function createUpdater(options: {
	isLive(): boolean;
	beta: boolean;
	notify(update: Update): void;
}) {
	let version = '';
	let ready = false;

	autoUpdater.autoDownload = true;
	autoUpdater.autoInstallOnAppQuit = true;
	autoUpdater.allowPrerelease = options.beta;
	autoUpdater.logger = null;
	autoUpdater.on('update-available', (info) => (version = info.version));
	autoUpdater.on('download-progress', ({ percent }) =>
		options.notify({ version, ready: false, percent }),
	);
	autoUpdater.on('update-downloaded', (info) => {
		ready = true;
		options.notify({ version: info.version, ready, percent: 100 });
	});
	autoUpdater.on('error', (error) => console.error('Update fehlgeschlagen:', error.message));

	const check = async () => {
		if (!app.isPackaged || options.isLive() || ready) return;
		await autoUpdater.checkForUpdates().catch(() => undefined);
	};
	// Die Oberfläche muss zuerst zuhören.
	setTimeout(check, 3_000);
	setInterval(check, HALF_HOUR);

	const install = () => autoUpdater.quitAndInstall(true, true);

	return {
		install,
		setBeta(beta: boolean) {
			autoUpdater.allowPrerelease = beta;
			void check();
		},
		/** Der Server nimmt diese Version nicht mehr: laden, installieren, neu starten. */
		async now(): Promise<string | null> {
			if (!app.isPackaged) return 'Beim Entwickeln gibt es keine Updates.';
			try {
				if (!ready) {
					const result = await autoUpdater.checkForUpdates();
					if (!result?.isUpdateAvailable) return 'Es ist noch keine neuere Version veröffentlicht.';
					await result.downloadPromise;
				}
				install();
				return null;
			} catch {
				return 'Das Update liess sich nicht laden. Bist du mit dem Internet verbunden?';
			}
		},
	};
}
