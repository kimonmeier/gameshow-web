import type { z } from 'zod';
import type { Field } from './settings';
import type { Value } from './values';

/** Version des Vertrags zwischen App und Spiel. Steigt nur, wenn alte Pakete nicht mehr laufen. */
export const API_VERSION = 1;

export type PlayerId = string & { readonly __brand: 'PlayerId' };
export type TeamId = string & { readonly __brand: 'TeamId' };

export interface Person {
	id: PlayerId;
	name: string;
	connected: boolean;
}

/** Punkte, Kontrolle und Sieg gehören immer einem Team. 1 gegen 1 heisst: Teams mit einer Person. */
export interface Team {
	id: TeamId;
	name: string;
	/** CSS-Farbe des Teams. */
	color: string;
	members: PlayerId[];
}

/** Wer eine Nachricht schicken darf. Der Host prüft das, nicht das Spiel. */
export type Sender = 'gamemaster' | 'player' | 'control';

export interface MessageRule {
	from: Sender;
	schema: z.ZodType;
}

/** Für wen eine Ansicht gebaut wird. */
export type Viewer =
	{ role: 'stage' } | { role: 'gamemaster' } | { role: 'player'; id: PlayerId; team: TeamId };

export interface RoundOptions {
	/**
	 * Wessen Ton die Spieler während der Runde nicht hören: den der Gegner
	 * (Teams dürfen sich absprechen) oder den aller anderen.
	 */
	mute?: 'opponents' | 'everyone';
}

/**
 * Töne für alle. Bei `right` und `wrong` leuchtet dazu der Rand des Bilds grün oder rot.
 * `question`: Eine Runde beginnt. `letter`: Ein Buchstabe wird getippt. `flip`: Eine Karte
 * dreht sich. `place`: Etwas wird abgelegt. `lock`: Jemand legt sich fest. `reveal`: Eine
 * Antwort erscheint. `suspense`: Trommelwirbel vor der Auflösung.
 */
export type GameSound =
	'right' | 'wrong' | 'question' | 'letter' | 'flip' | 'place' | 'lock' | 'reveal' | 'suspense';

export interface GameContext {
	readonly players: {
		/** Alle Spieler, die in einem Team sitzen. */
		all(): Person[];
		get(id: PlayerId): Person | undefined;
	};

	readonly teams: {
		all(): Team[];
		of(player: PlayerId): Team;
		other(team: TeamId): Team;
		points(team: TeamId): number;
		addPoints(team: TeamId, delta: number): void;
	};

	/**
	 * Wer gerade am Zug ist. Die Teams wechseln sich ab, im Team geht es reihum.
	 * Fällt jemand aus, übernimmt der Partner.
	 */
	readonly turn: {
		/** Gibt einem Team den Zug, ohne Angabe dem ersten. */
		give(team?: TeamId): void;
		/** Das andere Team ist dran. */
		next(): void;
		current(): PlayerId | null;
		stop(): void;
	};

	/** Der Server entscheidet, wer zuerst war. Ein gesperrtes Team kann nicht buzzern. */
	readonly buzzer: {
		/**
		 * Gibt den Buzzer frei. Nach dem ersten Buzz schliesst er sich selbst.
		 * Mit `ready` zählt ein Buzz nur, wenn die Person schon bereit ist.
		 */
		open(
			onBuzz: (player: PlayerId, team: Team) => void,
			options?: { ready?: (player: PlayerId) => boolean },
		): void;
		lock(team: TeamId): void;
		close(): void;
		/** Gerade ist etwas Neues erschienen. Wer unter 0,1 s darauf reagiert, fällt im Fairplay auf. */
		revealed(): void;
	};

	/** Alle Uhren enden automatisch mit dem Spiel und stehen, wenn der Gamemaster anhält. */
	readonly clock: {
		after(ms: number, run: () => void): () => void;
		/** Wie `after`, aber für alle sichtbar. Es läuft immer nur eine. */
		countdown(ms: number, run: () => void): () => void;
	};

	/** Rahmen einer verdeckten Runde: Nur dazwischen meldet Fairplay etwas. */
	readonly round: {
		open(options?: RoundOptions): void;
		/** `correct`: wer richtig lag. Wer dabei das Fenster verlassen hatte, fällt auf. */
		close(correct?: PlayerId[]): void;
	};

	/**
	 * Zieht den nächsten unbenutzten Eintrag aus einer Liste der Einstellungen und
	 * merkt ihn sich als benutzt. Undefined, wenn nichts mehr da ist.
	 */
	draw<T>(list: string): T | undefined;
	/** Wie viele unbenutzte Einträge eine Liste noch hat. */
	remaining(list: string): number;

	/** Öffentliche Datei aus `assets/`, etwa ein Hintergrund. */
	asset(path: string): string;
	/**
	 * Datei, die etwas verraten könnte: aus `secret/` oder ein hochgeladenes Bild.
	 * Jeder Aufruf ergibt eine neue Zufallsadresse. Der Host löscht sie mit dem Spiel.
	 */
	secretAsset(path: string): string;
	/** Text aus `secret/`, bleibt auf dem Server. */
	secretText(path: string): string;

	sound(name: GameSound): void;

	/** Beendet das Spiel. Ohne Angabe gewinnt das Team mit mehr Punkten. */
	finish(winner?: TeamId | null): void;
}

export interface GameInstance {
	/** Rolle und Inhalt sind schon geprüft. `player` ist null beim Gamemaster. */
	onMessage(type: string, payload: unknown, player: PlayerId | null): void;

	/**
	 * Alles, was dieser Betrachter gerade sehen darf. Der Host ruft das nach jeder
	 * Änderung für jeden auf und verschickt es. Was Spieler nicht wissen dürfen,
	 * gehört nicht hinein: Es gibt keinen anderen Weg vom Server zu ihnen.
	 */
	view(viewer: Viewer): unknown;

	/** Der Gamemaster wiederholt die Runde. Die Punkte hat der Host schon zurückgesetzt. */
	repeat?(): void;

	/** Eine Person ist ausgefallen oder zurückgekehrt. */
	onPresence?(player: PlayerId, connected: boolean): void;

	/** Was nach einem Neustart des Servers nötig ist, um weiterzumachen. Muss JSON sein. */
	save?(): unknown;

	/**
	 * Jeder Wert, der den Stand des Spiels ausmacht, für die Experten-Optionen. Der
	 * Gamemaster korrigiert damit falsche Werte. Nur er bekommt sie zu sehen.
	 */
	values?(): Record<string, Value>;

	dispose?(): void;
}

export interface ServerGame<S = any> {
	apiVersion: typeof API_VERSION;
	/** Erlaubte Personen pro Team, z. B. [1, 2]. */
	teamSizes: number[];
	/**
	 * Was der Gamemaster einstellen kann. Die App baut daraus das Formular. Heisst eine
	 * Zahl `toWin`, zeigt das Bild bei jedem Team so viele Felder für die Punkte zum Sieg.
	 */
	settings: Field[];
	/**
	 * Prüft vollständige Einstellungen auf Fehler, die das Formular nicht kennt, etwa eine
	 * Rechnung, die nicht aufgeht. Solange ein Text zurückkommt, startet das Spiel nicht.
	 */
	check?(settings: S): string[];
	/**
	 * Testrunde vor dem Spiel, damit alle den Ablauf an einem Beispiel sehen. Ersetzt für
	 * diese Runde Einstellungen, vor allem Listen. Nimm Beispiele, die im Spiel nicht vorkommen.
	 */
	practice?: Partial<S> & Record<string, unknown>;
	messages: Record<string, MessageRule>;
	create(ctx: GameContext, settings: S, saved?: any): GameInstance;
}

/** Beschreibung eines Spiels, `manifest.json` im Quellordner. */
export interface GameInfo {
	id: string;
	name: string;
	version: string;
	description: string;
	apiVersion: number;
}

/** `manifest.json` im Paket: dazu die Prüfsumme jeder Datei. */
export interface Manifest extends GameInfo {
	files: Record<string, string>;
}
