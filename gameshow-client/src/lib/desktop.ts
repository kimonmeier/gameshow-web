import type { CameraStatus } from 'gameshow-lib/protocol';

/** Was die Desktop-App der Oberfläche anbietet. Im Browser fehlt es. */
export interface DesktopBridge {
	version: string;
	/** Lädt ein Spiel, prüft Signatur und Prüfsummen und gibt seine lokale Adresse zurück. */
	loadGame(server: string, hash: string): Promise<string>;
	startCamera(url: string): void;
	stopCamera(): void;
	onCamera(listener: (status: CameraStatus) => void): () => void;
	/** Verdeckte Runde: Fenster schützen, bei „streng“ im Vollbild. Mit Erlaubnis bleibt es im Stream sichtbar. */
	guard(open: boolean, fullscreen: boolean, mayStream: boolean): void;
	onAway(listener: (away: boolean) => void): () => void;
	/** Während einer Show sucht die App keine Updates. */
	setLive(live: boolean): void;
	onUpdate(
		listener: (update: { version: string; ready: boolean; percent: number }) => void,
	): () => void;
	/** Sofort suchen, laden und neu starten. */
	updateNow(): Promise<string | null>;
	installUpdate(): void;
	getBeta(): Promise<boolean>;
	setBeta(beta: boolean): void;
	startLocalServer(): Promise<{ url: string; secret: string; addresses: string[] }>;
	stopLocalServer(): void;
}

declare global {
	interface Window {
		gameshow?: DesktopBridge;
	}
}

export const desktop = typeof window === 'undefined' ? undefined : window.gameshow;
