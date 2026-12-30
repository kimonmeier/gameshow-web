import type { GameInfo, GameSound, PlayerId, Team, TeamId } from 'gameshow-sdk';
import type { Field } from 'gameshow-sdk/settings';
import type { Shape } from 'gameshow-sdk/values';
import { z } from 'zod';
import type { CameraStream } from './camera';

/** Steigt nur, wenn sich Nachrichten so ändern, dass ältere Apps nicht mehr mitkommen. */
export const PROTOCOL_VERSION = 1;
/** Die älteste Version, die der Server noch versteht. */
export const MIN_PROTOCOL_VERSION = 1;

export type Role = 'player' | 'gamemaster' | 'stage';

/** Was die App beim Verbinden mitschickt. */
export interface Handshake {
	protocol: number;
	role: Role;
	/** Passwort des Gamemasters, Schlüssel der Bühne oder Beitrittscode der Spieler. */
	secret?: string;
	/** Nur Spieler: holt den eigenen Platz zurück. */
	token?: string;
	name?: string;
	/** Nur Spieler: hat gelesen, was die App in dieser Show meldet. */
	consent?: boolean;
}

/** Warum der Server eine Verbindung ablehnt. */
export type Refusal =
	| 'UPDATE_REQUIRED'
	| 'WRONG_SECRET'
	| 'TOO_MANY_ATTEMPTS'
	| 'SEAT_GONE'
	| 'NAME_MISSING'
	| 'CONSENT_MISSING'
	| 'SHOW_FULL';

/** Nur auf der ersten Antwort: So findet der Spieler nach einem Ausfall zurück. */
export interface Welcome {
	me: PlayerId | null;
	token: string | null;
}

export type FairplayLevel = 'relaxed' | 'normal' | 'strict';
export type SignalKind = 'left-window' | 'too-fast' | 'pasted' | 'camera-off' | 'connection-jump';
export type Light = 'green' | 'yellow' | 'red';
export type CameraStatus = 'none' | 'starting' | 'live' | 'failed';

export interface Signal {
	id: number;
	player: PlayerId;
	kind: SignalKind;
	ms?: number;
	at: number;
	/** Laufende Nummer der verdeckten Runde. */
	round: number;
}

export type Phase = 'lobby' | 'pause' | 'rules' | 'game' | 'result' | 'scores' | 'winner';
export type SoundName = GameSound | 'buzz' | 'tick' | 'last' | 'next' | 'win' | 'point' | 'screen';

export interface PersonView {
	id: PlayerId;
	name: string;
	connected: boolean;
	team: TeamId | null;
	camera: CameraStream;
	cameraStatus: CameraStatus;
	/** Erst wenn der Gamemaster die Person einblendet, ist ihr Bild zu sehen. */
	cameraShown: boolean;
	/** Darf das Spielfenster auch in verdeckten Runden teilen, etwa im Discord-Stream. */
	mayStream: boolean;
}

export interface TeamView extends Team {
	showPoints: number;
	gamePoints: number;
	locked: boolean;
}

export interface GameSummary extends GameInfo {
	hash: string;
	teamSizes: number[];
}

/** Der ganze Stand, wie ihn dieser Betrachter sehen darf. Kommt nach jeder Änderung. */
export interface ShowView {
	role: Role;
	me: PlayerId | null;
	phase: Phase;
	started: boolean;
	targetPoints: number;
	/** `ascending`: Spiel 4 zählt vier Punkte. `single`: jedes Spiel zählt einen. */
	scoring: 'ascending' | 'single';
	gameNumber: number;
	teams: TeamView[];
	people: PersonView[];
	gamemaster: {
		name: string;
		connected: boolean;
		camera: CameraStream;
		cameraStatus: CameraStatus;
		/** Eigener vdo.ninja-Link statt der Kamera der App. */
		link: string | null;
	};
	twitch: string;
	fairplay: FairplayLevel;
	/** Ton der anderen über die App. Aus, wenn ihr über Discord redet. */
	appAudio: boolean;
	/** Wessen Ton dieser Betrachter gerade nicht hören soll. */
	muted: PlayerId[];
	/** Läuft gerade eine verdeckte Runde? */
	roundOpen: boolean;
	paused: boolean;
	music: boolean;
	turn: PlayerId | null;
	buzzer: { state: 'closed' | 'open' | 'taken'; by: PlayerId | null };
	/** Sichtbare Uhr. Steht beim Anhalten still. */
	countdown: { remainingMs: number; totalMs: number } | null;
	game: {
		id: string;
		hash: string;
		name: string;
		/** Das Spiel ist entschieden, der Gamemaster zeigt gleich den Sieger. */
		over: { winner: TeamId | null } | null;
		/** Testrunde zum Zeigen. Nichts davon zählt. */
		practice: boolean;
		/** Punkte zum Sieg, falls das Spiel ein festes Ziel hat. */
		goal: number | null;
		view: unknown;
	} | null;
	result: { winner: TeamId | null; points: number } | null;
	/** Nur für einen selbst und nur auf Stufe „streng“: Hierhin sendet das Handy. */
	roomCamera: CameraStream | null;
	/** Alle installierten Spiele, damit die App sie vorab lädt. */
	packages: { id: string; hash: string }[];
	/** Nur für den Gamemaster. */
	desk?: DeskView;
}

export interface DeskView {
	joinCode: string;
	stageKey: string;
	games: GameSummary[];
	rulesText: string | null;
	/** Was Bühne und Spieler vom Spiel sehen, ohne Lösungen. */
	picture: unknown;
	/** Pro Person: Spiel geladen, Leitung, Fairplay. */
	status: Record<
		PlayerId,
		{ ready: boolean; roundTrip: number; light: Light; away: boolean; roomCamera: CameraStream }
	>;
	stageConnected: boolean;
	stageReady: boolean;
	/** Was gegen einen Spielstart spricht. */
	blockers: string[];
	signals: Signal[];
	buzzes: { player: PlayerId; behindMs: number }[];
	/** Fehler im laufenden Spiel. */
	fault: string | null;
	canUndo: string | null;
	canRepeat: boolean;
	/** Das vorbereitete Spiel hat eine Testrunde. */
	canPractice: boolean;
}

export interface GameSettings {
	fields: Field[];
	settings: Record<string, unknown>;
	/** Pro Liste, welche Einträge schon gespielt sind. */
	used: Record<string, boolean[]>;
	problems: string[];
}

const team = z.string() as unknown as z.ZodType<TeamId>;
const player = z.string() as unknown as z.ZodType<PlayerId>;
const name = z.string().trim().min(1).max(40);

/** Alles, was der Gamemaster auslösen kann. */
export const DeskAction = z.discriminatedUnion('do', [
	z.object({
		do: z.literal('configure'),
		targetPoints: z.number().int().min(1).max(200).optional(),
		scoring: z.enum(['ascending', 'single']).optional(),
		fairplay: z.enum(['relaxed', 'normal', 'strict']).optional(),
		twitch: z
			.string()
			.trim()
			.regex(/^\w{0,25}$/)
			.optional(),
		appAudio: z.boolean().optional(),
		gamemasterName: name.optional(),
		gamemasterLink: z.string().max(500).nullable().optional(),
	}),
	z.object({ do: z.literal('assign'), player, team: team.nullable() }),
	z.object({ do: z.literal('renamePlayer'), player, name }),
	z.object({ do: z.literal('renameTeam'), team, name }),
	z.object({ do: z.literal('kick'), player }),
	z.object({
		do: z.literal('points'),
		team,
		kind: z.enum(['show', 'game']),
		delta: z.number().int().min(-100).max(100),
	}),
	/** Ohne Person gilt es für alle. */
	z.object({ do: z.literal('showCamera'), player: player.optional(), on: z.boolean() }),
	z.object({ do: z.literal('allowStream'), player, on: z.boolean() }),
	z.object({ do: z.literal('undo') }),
	z.object({ do: z.literal('startShow') }),
	z.object({ do: z.literal('resetShow') }),
	z.object({ do: z.literal('screen'), phase: z.enum(['pause', 'scores', 'winner']) }),
	z.object({ do: z.literal('prepare'), game: z.string() }),
	/** Mit `practice` läuft nur die Testrunde. Ein Start danach beendet sie. */
	z.object({
		do: z.literal('startGame'),
		force: z.boolean().optional(),
		practice: z.boolean().optional(),
	}),
	/** Zurück zu den Regeln, die Punkte der Testrunde verfallen. */
	z.object({ do: z.literal('endPractice') }),
	/** Bricht das Spiel ohne Wertung ab. */
	z.object({ do: z.literal('abortGame') }),
	/** Beendet das Spiel mit dem aktuellen Punktestand. */
	z.object({ do: z.literal('endGame') }),
	z.object({ do: z.literal('showResult') }),
	z.object({ do: z.literal('repeatRound') }),
	z.object({ do: z.literal('clock'), paused: z.boolean() }),
	z.object({ do: z.literal('buzzer'), open: z.boolean() }),
	z.object({ do: z.literal('turn'), player: player.nullable() }),
	z.object({ do: z.literal('sound'), name: z.enum(['right', 'wrong', 'next', 'win']) }),
	z.object({ do: z.literal('music'), on: z.boolean() }),
	z.object({ do: z.literal('newJoinCode') }),
	z.object({ do: z.literal('removeGame'), game: z.string() }),
]);
export type DeskAction = z.infer<typeof DeskAction>;

/** Was die App eines Spielers von sich aus meldet. */
export const Report = z.discriminatedUnion('kind', [
	/** Das Spielfenster ist nicht mehr vorne. Wohin gewechselt wurde, meldet die App nie. */
	z.object({ kind: z.literal('away'), away: z.boolean() }),
	z.object({ kind: z.literal('pasted') }),
	z.object({ kind: z.literal('camera'), status: z.enum(['none', 'starting', 'live', 'failed']) }),
]);
export type Report = z.infer<typeof Report>;

/** Zusammengehörige Werte in den Experten-Optionen. */
export interface ValueGroup {
	id: string;
	title: string;
	values: {
		key: string;
		label: string;
		help?: string;
		shape: Shape;
		value: unknown;
		/** Läuft von selbst weiter, etwa eine Uhr. */
		live?: boolean;
	}[];
}
export interface ValueState {
	groups: ValueGroup[];
	/** Was «Zurücknehmen» rückgängig macht. */
	canUndo: string | null;
}
/** `before` ist der Wert, den der Gamemaster beim Ändern gesehen hat. */
export const ValueChange = z.object({
	group: z.string(),
	key: z.string(),
	before: z.unknown(),
	value: z.unknown(),
});
export type ValueChange = z.infer<typeof ValueChange>;

export type Reply = { ok: true } | { ok: false; error: string };

export interface ClientToServerEvents {
	buzz: () => void;
	game: (type: string, payload: unknown) => void;
	report: (report: Report) => void;
	ready: (hashes: string[]) => void;
	leave: () => void;
	desk: (action: DeskAction, reply: (result: Reply) => void) => void;
	/** Alle Werte der Show samt Lösungen, nur für den Gamemaster. */
	values: (reply: (state: ValueState) => void) => void;
	setValues: (changes: ValueChange[], reply: (result: Reply) => void) => void;
	undoValues: (reply: (result: Reply) => void) => void;
	loadSettings: (game: string, reply: (result: GameSettings | null) => void) => void;
	saveSettings: (
		game: string,
		settings: unknown,
		reply: (result: GameSettings | null) => void,
	) => void;
	resetUsed: (game: string, list: string, reply: (result: GameSettings | null) => void) => void;
}

export interface ServerToClientEvents {
	welcome: (welcome: Welcome) => void;
	view: (view: ShowView) => void;
	sound: (name: SoundName) => void;
	/** Misst die Laufzeit. Die App antwortet sofort. */
	probe: (answer: () => void) => void;
	/** Der Platz ist weg: entfernt oder auf einem anderen Gerät übernommen. */
	dismissed: (reason: 'kicked' | 'elsewhere') => void;
}
