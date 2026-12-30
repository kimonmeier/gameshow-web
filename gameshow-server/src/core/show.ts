import { randomBytes, randomInt } from 'node:crypto';
import { toCamLink, type CameraStream } from 'gameshow-lib/camera';
import type {
	CameraStatus,
	DeskAction,
	DeskView,
	FairplayLevel,
	Phase,
	Report,
	Role,
	ShowView,
	Signal,
	SignalKind,
	SoundName,
} from 'gameshow-lib/protocol';
import type {
	GameContext,
	GameInstance,
	PlayerId,
	RoundOptions,
	Team,
	TeamId,
	Viewer,
} from 'gameshow-sdk';
import { isTeamPlay, teamLabel } from 'gameshow-sdk/label';
import { rulesText } from 'gameshow-sdk/rules';
import { WAIT_MS, fairTime, inOrder, median, tooFast, type Buzz } from './buzzer';
import type { Clock, TimerHandle } from './Clock';
import { light } from './fair-play';
import { Expert } from './expert';
import { Refused } from './refused';
import type { InstalledGame, Library } from './library';

/** So lange bleibt ein Platz reserviert, solange die Show nicht läuft. Danach unbegrenzt. */
export const LOBBY_GRACE_MS = 2 * 60 * 1000;
export const MAX_PEOPLE = 8;
const MAX_TEAM_SIZE = 2;
/** Meldungen, die kurz nach dem Ende eintreffen, zählen noch zur Runde. */
const LATE_REPORT_MS = 3_000;
const CAMERA_GRACE_MS = 3_000;
const MIN_AWAY_MS = 1_000;

interface PersonState {
	id: PlayerId;
	name: string;
	token: string;
	team: TeamId | null;
	camera: CameraStream;
	roomCamera: CameraStream;
	connected: boolean;
	cameraStatus: CameraStatus;
	cameraShown: boolean;
	mayStream: boolean;
	cameraOffSince: number | null;
	awaySince: number | null;
	ready: string[];
	roundTrips: number[];
	reaper: TimerHandle | null;
}

interface TeamState {
	id: TeamId;
	name: string;
	color: string;
	showPoints: number;
	gamePoints: number;
}

interface Round {
	number: number;
	openedAt: number;
	closedAt: number | null;
	mute: RoundOptions['mute'];
	correct: PlayerId[];
}

interface Run {
	game: InstalledGame;
	instance: GameInstance;
	settings: Record<string, any>;
	timers: Set<TimerHandle>;
	countdown: { handle: TimerHandle; totalMs: number } | null;
	secretFiles: string[];
	over: { winner: TeamId | null } | null;
	fault: string | null;
	/** Punktestand beim Beginn der Runde, für „Runde wiederholen“. */
	checkpoint: number[] | null;
	/** Nur in der Testrunde: was danach wieder gilt und wie viel pro Liste schon gezogen ist. */
	practice: {
		journal: Show['journal'];
		index: number[];
		drawn: Record<string, number>;
	} | null;
}

export interface ShowHooks {
	/** Etwas hat sich geändert: neu verschicken und sichern. */
	changed(): void;
	sound(name: SoundName): void;
	dismiss(player: PlayerId, reason: 'kicked'): void;
}

const stream = (): CameraStream => ({
	id: randomBytes(12).toString('hex'),
	password: randomBytes(12).toString('hex'),
});

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () =>
	Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

const newTeams = (): TeamState[] => [
	{
		id: 'violett' as TeamId,
		name: 'Team Violett',
		color: '#a855f7',
		showPoints: 0,
		gamePoints: 0,
	},
	{ id: 'cyan' as TeamId, name: 'Team Cyan', color: '#22d3ee', showPoints: 0, gamePoints: 0 },
];

/**
 * Die ganze Show, ohne Netzwerk. Kennt kein einzelnes Spiel: Mit dem laufenden
 * Spiel spricht sie nur über den Vertrag aus gameshow-sdk.
 */
export class Show {
	readonly people = new Map<PlayerId, PersonState>();
	teams = newTeams();
	phase: Phase = 'lobby';
	started = false;
	targetPoints = 11;
	scoring: ShowView['scoring'] = 'ascending';
	gameNumber = 0;
	fairplay: FairplayLevel = 'normal';
	twitch = '';
	appAudio = true;
	music = false;
	gamemaster = {
		name: 'Gamemaster',
		camera: stream(),
		cameraStatus: 'none' as CameraStatus,
		link: null as string | null,
		connected: false,
	};
	stage = { connections: 0, ready: [] as string[] };
	prepared: string | null = null;
	run: Run | null = null;
	result: ShowView['result'] = null;
	turn: { team: TeamId | null; index: number[] } = { team: null, index: [0, 0] };
	round: Round | null = null;
	rounds = 0;
	signals: Signal[] = [];
	private signalCount = 0;
	journal: { label: string; points: [number, number][] }[] = [];
	buzzer = {
		state: 'closed' as 'closed' | 'open' | 'taken',
		by: null as PlayerId | null,
		locked: new Set<TeamId>(),
		pending: [] as Buzz[],
		wait: null as TimerHandle | null,
		last: [] as Buzz[],
		shownAt: 0,
		onBuzz: null as ((player: PlayerId, team: Team) => void) | null,
		/** Mit dieser Prüfung zählt nur, wer schon bereit ist. */
		ready: null as ((player: PlayerId) => boolean) | null,
	};
	private readonly secrets = new Map<string, Uint8Array>();
	/** Direkter Zugriff auf alle Werte, nur für den Gamemaster. */
	readonly expert: Expert;
	joinCode = newCode();
	stageKey = randomBytes(16).toString('hex');

	constructor(
		private readonly library: Library,
		private readonly clock: Clock,
		private readonly hooks: ShowHooks,
	) {
		this.expert = new Expert(this, clock, library);
	}

	// ---------------------------------------------------------------- Personen

	/** Neuer Spieler. Bekommt den ersten freien Teamplatz, sonst einen auf der Bank. */
	join(name: string): PersonState {
		if (this.people.size >= MAX_PEOPLE) throw new Refused('Die Show ist voll.');

		const [a, b] = this.teams.map((team) => this.members(team.id).length);
		const smaller = b < a ? 1 : 0;
		const hasRoom = Math.min(a, b) < MAX_TEAM_SIZE && !this.run;

		const person: PersonState = {
			id: randomBytes(8).toString('hex') as PlayerId,
			name: name.trim().slice(0, 40),
			token: randomBytes(24).toString('hex'),
			team: hasRoom ? this.teams[smaller].id : null,
			camera: stream(),
			roomCamera: stream(),
			connected: true,
			cameraStatus: 'none',
			cameraShown: false,
			mayStream: false,
			cameraOffSince: null,
			awaySince: null,
			ready: [],
			roundTrips: [],
			reaper: null,
		};

		this.people.set(person.id, person);
		this.hooks.changed();
		return person;
	}

	/** Holt den Platz zu einem Token zurück. */
	rejoin(token: string): PersonState | undefined {
		const person = [...this.people.values()].find((entry) => entry.token === token);
		if (!person) return undefined;

		if (person.reaper !== null) this.clock.cancel(person.reaper);
		person.reaper = null;
		person.roundTrips = [];

		if (!person.connected) {
			person.connected = true;
			this.presence(person);
		}

		this.hooks.changed();
		return person;
	}

	/** Die Verbindung ist weg, der Platz bleibt. */
	drop(id: PlayerId): void {
		const person = this.people.get(id);
		if (!person?.connected) return;

		person.connected = false;
		person.cameraStatus = 'none';
		person.cameraOffSince = null;
		person.awaySince = null;
		person.ready = [];

		if (!this.started) {
			person.reaper = this.clock.after(LOBBY_GRACE_MS, () => this.remove(id));
		}

		this.presence(person);
		this.hooks.changed();
	}

	private presence(person: PersonState): void {
		if (person.team) {
			this.guarded((run) => run.instance.onPresence?.(person.id, person.connected));
		}
	}

	remove(id: PlayerId): void {
		const person = this.people.get(id);
		if (!person) return;
		if (person.reaper !== null) this.clock.cancel(person.reaper);
		this.people.delete(id);
		this.signals = this.signals.filter((signal) => signal.player !== id);
		this.hooks.changed();
	}

	gamemasterOnline(connected: boolean): void {
		this.gamemaster.connected = connected;
		if (!connected) this.gamemaster.cameraStatus = 'none';
		this.hooks.changed();
	}

	gamemasterCamera(status: CameraStatus): void {
		this.gamemaster.cameraStatus = status;
		this.hooks.changed();
	}

	stageOnline(connected: boolean): void {
		this.stage.connections += connected ? 1 : -1;
		if (this.stage.connections === 0) this.stage.ready = [];
		this.hooks.changed();
	}

	ready(who: PlayerId | 'stage', hashes: string[]): void {
		if (who === 'stage') this.stage.ready = hashes;
		else if (this.people.has(who)) this.people.get(who)!.ready = hashes;
		this.hooks.changed();
	}

	roundTrip(id: PlayerId, ms: number): void {
		const person = this.people.get(id);
		if (!person) return;
		person.roundTrips = [...person.roundTrips, ms].slice(-9);
	}

	members(team: TeamId): PersonState[] {
		return [...this.people.values()].filter((person) => person.team === team);
	}

	seated(): PersonState[] {
		return [...this.people.values()].filter((person) => person.team !== null);
	}

	private team(id: TeamId): TeamState {
		const team = this.teams.find((entry) => entry.id === id);
		if (!team) throw new Refused('Diese Seite gibt es nicht.');
		return team;
	}

	/** Bei einer Person ihr Name, sonst der Teamname. */
	label(team: TeamState): string {
		return teamLabel(this.toTeam(team), this.members(team.id));
	}

	get teamPlay(): boolean {
		return isTeamPlay(this.teams.map(this.toTeam));
	}

	private toTeam = (team: TeamState): Team => ({
		id: team.id,
		name: team.name,
		color: team.color,
		members: this.members(team.id).map((person) => person.id),
	});

	// ----------------------------------------------------------------- Buzzer

	private openBuzzer(
		onBuzz: ((player: PlayerId, team: Team) => void) | null,
		ready: ((player: PlayerId) => boolean) | null = null,
	): void {
		this.resetBuzzer();
		this.buzzer.state = 'open';
		this.buzzer.onBuzz = onBuzz;
		this.buzzer.ready = ready;
		this.buzzer.shownAt = 0;
	}

	private resetBuzzer(): void {
		if (this.buzzer.wait !== null) this.clock.cancel(this.buzzer.wait);
		Object.assign(this.buzzer, {
			state: 'closed',
			by: null,
			pending: [],
			wait: null,
			onBuzz: null,
			ready: null,
		});
		this.buzzer.locked.clear();
	}

	/** Der Server entscheidet, ob ein Buzz zählt und wann er kam. */
	buzz(id: PlayerId): void {
		const { buzzer } = this;
		const person = this.people.get(id);

		if (
			buzzer.state !== 'open' ||
			this.clock.isPaused ||
			!person?.team ||
			buzzer.locked.has(person.team) ||
			buzzer.pending.some((buzz) => buzz.player === id)
		) {
			return;
		}
		const { ready } = buzzer;
		if (ready) {
			let counts = false;
			this.guarded(() => (counts = ready(id)));
			if (!counts) return;
		}

		buzzer.pending.push({
			player: id,
			arrivedAt: this.clock.now(),
			roundTrip: median(person.roundTrips),
		});
		buzzer.wait ??= this.clock.after(WAIT_MS, () => this.decideBuzz());
	}

	private decideBuzz(): void {
		const { buzzer } = this;
		const order = inOrder(buzzer.pending);
		const [first] = order;
		const person = this.people.get(first.player);

		buzzer.wait = null;
		buzzer.pending = [];
		buzzer.last = order;
		if (!person?.team) return;

		buzzer.state = 'taken';
		buzzer.by = first.player;
		if (buzzer.shownAt && tooFast(first, buzzer.shownAt)) this.signal(first.player, 'too-fast');

		this.hooks.sound('buzz');
		const team = this.toTeam(this.team(person.team));
		const { onBuzz } = buzzer;
		if (onBuzz) this.guarded(() => onBuzz(first.player, team));
		this.hooks.changed();
	}

	/** Die Leitung war beim Buzz viel langsamer als sonst. */
	connectionJump(id: PlayerId): void {
		this.signal(id, 'connection-jump');
	}

	// --------------------------------------------------------------- Fairplay

	report(id: PlayerId, report: Report): void {
		const person = this.people.get(id);
		if (!person) return;

		switch (report.kind) {
			case 'away':
				if (report.away) person.awaySince ??= this.clock.now();
				else {
					this.settleAway(person);
					person.awaySince = null;
				}
				break;
			case 'pasted':
				this.signal(id, 'pasted');
				break;
			case 'camera':
				this.cameraReport(person, report.status);
		}

		this.hooks.changed();
	}

	private cameraReport(person: PersonState, status: CameraStatus): void {
		const wasLive = person.cameraStatus === 'live';
		person.cameraStatus = status;

		if (status === 'live') {
			person.cameraOffSince = null;
		} else if (wasLive) {
			const since = this.clock.now();
			person.cameraOffSince = since;
			this.clock.after(CAMERA_GRACE_MS, () => {
				if (person.cameraOffSince === since) this.signal(person.id, 'camera-off');
			});
		}
	}

	/** Schreibt eine Meldung für die Zeit, die jemand während der Runde weg war. */
	private settleAway(person: PersonState): void {
		const { round } = this;
		if (!round || person.awaySince === null || round.closedAt !== null) return;

		const ms = this.clock.now() - Math.max(person.awaySince, round.openedAt);
		if (ms >= MIN_AWAY_MS) this.signal(person.id, 'left-window', ms);
	}

	private signal(player: PlayerId, kind: SignalKind, ms?: number): void {
		const { round } = this;
		const now = this.clock.now();
		const inRound = round && (round.closedAt === null || now - round.closedAt <= LATE_REPORT_MS);

		if (this.fairplay === 'relaxed' || !inRound || !this.people.get(player)?.team) return;

		this.signals.push({
			id: ++this.signalCount,
			player,
			kind,
			...(ms !== undefined && { ms }),
			at: now,
			round: round.number,
		});
		this.signals = this.signals.slice(-200);
		this.hooks.changed();
	}

	private openRound(options: RoundOptions = {}): void {
		this.closeRound();
		this.rounds += 1;
		this.round = {
			number: this.rounds,
			openedAt: this.clock.now(),
			closedAt: null,
			mute: options.mute,
			correct: [],
		};
		if (this.run) this.run.checkpoint = this.teams.map((team) => team.gamePoints);
	}

	private closeRound(correct: PlayerId[] = []): void {
		if (!this.round || this.round.closedAt !== null) return;
		// Wer bis zum Schluss weg ist, zählt auch.
		this.seated().forEach((person) => this.settleAway(person));
		this.round.closedAt = this.clock.now();
		this.round.correct = correct;
	}

	private lightOf(id: PlayerId) {
		const { round } = this;
		if (!round) return 'green' as const;
		return light(
			this.signals.filter((signal) => signal.player === id && signal.round === round.number),
			round.correct.includes(id),
		);
	}

	// ----------------------------------------------------------------- Punkte

	points(): [number, number][] {
		return this.teams.map((team) => [team.showPoints, team.gamePoints]);
	}

	/** Nach einer Änderung in den Experten-Optionen. */
	expertChanged(before: [number, number][]): void {
		if (JSON.stringify(before) !== JSON.stringify(this.points())) {
			this.remember('Änderung in den Experten-Optionen', before);
		}
		this.hooks.changed();
	}

	private remember(label: string, points = this.points()): void {
		this.journal.push({ label, points });
		this.journal = this.journal.slice(-50);
	}

	private addGamePoints(id: TeamId, delta: number): void {
		const team = this.team(id);
		this.remember(`${delta > 0 ? '+' : ''}${delta} für ${this.label(team)}`);
		team.gamePoints = Math.max(team.gamePoints + delta, 0);
	}

	// ----------------------------------------------------------------- Am Zug

	private currentTurn(): PlayerId | null {
		const at = this.teams.findIndex((team) => team.id === this.turn.team);
		if (at < 0) return null;

		const members = this.members(this.teams[at].id);
		if (members.length === 0) return null;

		const planned = members[this.turn.index[at] % members.length];
		if (planned.connected) return planned.id;
		// Der Partner springt ein, bis die Person zurück ist.
		return (members.find((person) => person.connected) ?? planned).id;
	}

	private nextTurn(): void {
		const at = this.teams.findIndex((team) => team.id === this.turn.team);
		if (at >= 0) this.turn.index[at] += 1;
		this.turn.team = this.teams[at === 0 ? 1 : 0].id;
	}

	// ------------------------------------------------------------------ Spiel

	/** Führt Code des Spiels aus. Ein Fehler hält nur das Spiel an, nie die Show. */
	private guarded(action: (run: Run) => void): void {
		const { run } = this;
		if (!run || run.over) return;

		try {
			action(run);
		} catch (error) {
			console.error(`Fehler in ${run.game.package.manifest.name}:`, error);
			run.fault = (error as Error)?.message ?? String(error);
			this.clock.pause();
		}

		this.hooks.changed();
	}

	private schedule(run: Run, ms: number, action: () => void): TimerHandle {
		const handle = this.clock.after(ms, () => {
			run.timers.delete(handle);
			if (run.countdown?.handle === handle) run.countdown = null;
			if (this.run === run) this.guarded(action);
		});
		run.timers.add(handle);
		return handle;
	}

	private context(run: Run): GameContext {
		const id = run.game.package.manifest.id;
		/** Nach dem Ende bewirkt das Spiel nichts mehr. */
		const alive = () => this.run === run && !run.over;
		const cancel = (handle: TimerHandle) => {
			this.clock.cancel(handle);
			run.timers.delete(handle);
			if (run.countdown?.handle === handle) run.countdown = null;
		};
		const toPerson = ({ id: player, name, connected }: PersonState) => ({
			id: player,
			name,
			connected,
		});
		const unused = (list: string) => {
			if (run.practice) {
				return ((run.settings[list] as unknown[]) ?? []).slice(run.practice.drawn[list] ?? 0);
			}
			const info = this.library.settings(id);
			return ((info?.settings[list] as unknown[]) ?? []).filter(
				(_, index) => !info!.used[list]?.[index],
			);
		};

		return {
			players: {
				all: () => this.seated().map(toPerson),
				get: (player) => {
					const person = this.people.get(player);
					return person && toPerson(person);
				},
			},
			teams: {
				all: () => this.teams.map(this.toTeam),
				of: (player) => this.toTeam(this.team(this.people.get(player)!.team!)),
				other: (team) => this.toTeam(this.teams.find((entry) => entry.id !== team)!),
				points: (team) => this.team(team).gamePoints,
				addPoints: (team, delta) => {
					if (alive()) this.addGamePoints(team, delta);
				},
			},
			turn: {
				give: (team) => {
					if (alive()) this.turn.team = team ?? this.teams[0].id;
				},
				next: () => {
					if (alive()) this.nextTurn();
				},
				current: () => this.currentTurn(),
				stop: () => {
					if (alive()) this.turn.team = null;
				},
			},
			buzzer: {
				open: (onBuzz, options) => {
					if (alive()) this.openBuzzer(onBuzz, options?.ready);
				},
				lock: (team) => {
					if (alive()) this.buzzer.locked.add(team);
				},
				close: () => {
					if (alive()) this.resetBuzzer();
				},
				revealed: () => {
					this.buzzer.shownAt = this.clock.now();
				},
			},
			clock: {
				after: (ms, action) => {
					if (!alive()) return () => {};
					const handle = this.schedule(run, ms, action);
					return () => cancel(handle);
				},
				countdown: (ms, action) => {
					if (!alive()) return () => {};
					if (run.countdown) cancel(run.countdown.handle);
					const handle = this.schedule(run, ms, action);
					run.countdown = { handle, totalMs: ms };
					return () => cancel(handle);
				},
			},
			round: {
				open: (options) => {
					if (alive()) this.openRound(options);
				},
				close: (correct) => {
					if (alive()) this.closeRound(correct);
				},
			},
			draw: <T>(list: string) => {
				const [item] = unused(list);
				if (item === undefined) return undefined;
				// Beispiele der Testrunde gelten nicht als gespielt.
				if (run.practice) run.practice.drawn[list] = (run.practice.drawn[list] ?? 0) + 1;
				else this.library.markUsed(id, list, item);
				return item as T;
			},
			remaining: (list) => unused(list).length,
			asset: (path) => `/spiele/${run.game.package.hash}/assets/${path}`,
			secretAsset: (path) => {
				const address = randomBytes(16).toString('hex');
				this.secrets.set(address, this.library.readSecret(run.game, path));
				run.secretFiles.push(address);
				return `/geheim/${address}`;
			},
			secretText: (path) =>
				new TextDecoder().decode(this.library.readSecret(run.game, `secret/${path}`)),
			sound: (name) => {
				if (alive()) this.hooks.sound(name);
			},
			finish: (winner) => {
				if (alive()) this.endRun(winner);
			},
		};
	}

	secretFile(address: string): Uint8Array | undefined {
		return this.secrets.get(address);
	}

	private createRun(game: InstalledGame, saved?: unknown, changed?: object, practice = false): Run {
		const { settings, problems } = this.library.settings(game.package.manifest.id)!;
		if (problems.length > 0) {
			throw new Refused(`Einstellungen unvollständig: ${problems.slice(0, 3).join('; ')}`);
		}
		Object.assign(settings, changed);
		this.expert.forget();

		const run: Run = {
			game,
			instance: null as unknown as GameInstance,
			settings,
			timers: new Set(),
			countdown: null,
			secretFiles: [],
			over: null,
			fault: null,
			checkpoint: null,
			practice: practice
				? { journal: [...this.journal], index: [...this.turn.index], drawn: {} }
				: null,
		};

		this.turn = { team: null, index: this.turn.index };
		this.resetBuzzer();
		this.round = null;
		this.run = run;

		try {
			run.instance = game.server.create(this.context(run), settings, saved);
		} catch (error) {
			this.dropRun();
			console.error(`${game.package.manifest.name} startet nicht:`, error);
			throw new Refused(`Das Spiel startet nicht: ${(error as Error).message}`);
		}

		return run;
	}

	/** Das Spiel ist entschieden, sein letztes Bild bleibt stehen. */
	private endRun(winner?: TeamId | null): void {
		const run = this.run!;
		const [a, b] = this.teams;
		const leader = a.gamePoints === b.gamePoints ? null : a.gamePoints > b.gamePoints ? a.id : b.id;

		this.closeRound();
		this.resetBuzzer();
		this.turn.team = null;
		this.stopTimers(run);
		this.music = false;
		run.over = { winner: winner === undefined ? leader : winner };
	}

	private stopTimers(run: Run): void {
		run.timers.forEach((handle) => this.clock.cancel(handle));
		run.timers.clear();
		run.countdown = null;
	}

	private dropRun(): void {
		const { run } = this;
		if (!run) return;

		this.stopTimers(run);
		run.secretFiles.forEach((address) => this.secrets.delete(address));
		this.resetBuzzer();
		this.closeRound();
		this.turn.team = null;
		this.run = null;
		this.music = false;
		this.clock.resume();

		try {
			run.instance?.dispose?.();
		} catch (error) {
			console.error('Aufräumen des Spiels fehlgeschlagen:', error);
		}
	}

	/** Nachricht an das laufende Spiel. Rolle und Inhalt prüft der Host, nicht das Spiel. */
	message(from: { role: Role; id: PlayerId | null }, type: string, payload: unknown): void {
		const { run } = this;
		if (!run || run.over || this.phase !== 'game') return;

		const rules = run.game.server.messages;
		const rule = Object.hasOwn(rules, type) ? rules[type] : undefined;
		if (!rule) return;

		const seated = from.role === 'player' && !!from.id && !!this.people.get(from.id)?.team;
		const allowed =
			rule.from === 'gamemaster'
				? from.role === 'gamemaster'
				: seated &&
					!this.clock.isPaused &&
					(rule.from === 'player' || this.currentTurn() === from.id);
		if (!allowed) return;

		const parsed = rule.schema.safeParse(payload ?? undefined);
		if (!parsed.success) return;

		this.guarded(() => run.instance.onMessage(type, parsed.data, seated ? from.id : null));
	}

	// ------------------------------------------------------------- Gamemaster

	/** Führt eine Aktion des Gamemasters aus. Wirft `Refused` mit lesbarem Grund. */
	desk(action: DeskAction): void {
		switch (action.do) {
			case 'configure':
				this.configure(action);
				break;
			case 'assign': {
				const person = this.person(action.player);
				if (this.run) throw new Refused('Während eines Spiels wechselt niemand den Platz.');
				if (action.team) {
					this.team(action.team);
					if (person.team !== action.team && this.members(action.team).length >= MAX_TEAM_SIZE) {
						throw new Refused('Dort spielen schon zwei Personen.');
					}
				}
				person.team = action.team;
				break;
			}
			case 'renamePlayer':
				this.person(action.player).name = action.name;
				break;
			case 'renameTeam':
				this.team(action.team).name = action.name;
				break;
			case 'kick':
				this.person(action.player);
				this.hooks.dismiss(action.player, 'kicked');
				this.remove(action.player);
				break;
			case 'points': {
				const team = this.team(action.team);
				const key = action.kind === 'show' ? 'showPoints' : 'gamePoints';
				this.remember(
					`${action.delta > 0 ? '+' : ''}${action.delta} von Hand für ${this.label(team)}`,
				);
				team[key] = Math.max(team[key] + action.delta, 0);
				if (action.delta > 0) this.hooks.sound('point');
				break;
			}
			case 'showCamera': {
				const people = action.player ? [this.person(action.player)] : [...this.people.values()];
				people.forEach((person) => (person.cameraShown = action.on));
				if (action.on) this.hooks.sound('screen');
				break;
			}
			case 'allowStream':
				this.person(action.player).mayStream = action.on;
				break;
			case 'undo': {
				const entry = this.journal.pop();
				if (!entry) throw new Refused('Es gibt nichts zurückzunehmen.');
				entry.points.forEach(([show, game], at) => {
					this.teams[at].showPoints = show;
					this.teams[at].gamePoints = game;
				});
				break;
			}
			case 'startShow':
				this.started = true;
				this.phase = 'pause';
				this.keepSeats();
				break;
			case 'resetShow':
				this.dropRun();
				Object.assign(this, {
					started: false,
					phase: 'lobby',
					gameNumber: 0,
					prepared: null,
					result: null,
					music: false,
					signals: [],
					journal: [],
				});
				this.turn = { team: null, index: [0, 0] };
				this.people.forEach((person) => (person.cameraShown = false));
				this.teams.forEach((team) => {
					team.showPoints = 0;
					team.gamePoints = 0;
				});
				break;
			case 'screen':
				if (this.run) throw new Refused('Es läuft noch ein Spiel.');
				if (
					action.phase === 'winner' &&
					!this.view('stage', null).teams.some((team) => team.showPoints >= this.targetPoints)
				) {
					throw new Refused('Noch hat niemand genug Punkte.');
				}
				this.phase = action.phase;
				this.prepared = null;
				this.hooks.sound(action.phase === 'winner' ? 'win' : 'screen');
				break;
			case 'prepare':
				this.prepare(action.game);
				break;
			case 'startGame':
				this.startGame(action.force ?? false, action.practice ?? false);
				break;
			case 'endPractice':
				if (!this.run?.practice) throw new Refused('Es läuft keine Testrunde.');
				this.endPractice();
				this.hooks.sound('screen');
				break;
			case 'abortGame':
				if (!this.run && this.phase !== 'rules') throw new Refused('Es läuft kein Spiel.');
				if (this.run && !this.run.practice) this.gameNumber -= 1;
				this.dropRun();
				this.prepared = null;
				this.phase = this.started ? 'pause' : 'lobby';
				break;
			case 'endGame':
				if (!this.run || this.run.over) throw new Refused('Es läuft kein Spiel.');
				this.run.fault = null;
				this.endRun();
				break;
			case 'showResult':
				this.showResult();
				break;
			case 'repeatRound':
				this.repeatRound();
				break;
			case 'clock':
				if (action.paused) this.clock.pause();
				else {
					if (this.run) this.run.fault = null;
					this.clock.resume();
				}
				break;
			case 'buzzer':
				if (this.run) throw new Refused('Im Spiel steuert das Spiel den Buzzer.');
				if (action.open) this.openBuzzer(null);
				else this.resetBuzzer();
				break;
			case 'turn': {
				const person = action.player && this.person(action.player);
				if (!person || !person.team) {
					this.turn.team = null;
					break;
				}
				const at = this.teams.findIndex((team) => team.id === person.team);
				this.turn.team = person.team;
				this.turn.index[at] = this.members(person.team).indexOf(person);
				break;
			}
			case 'sound':
				this.hooks.sound(action.name);
				break;
			case 'music':
				this.music = action.on;
				break;
			case 'newJoinCode':
				this.joinCode = newCode();
				break;
			case 'removeGame':
				if (this.run?.game.package.manifest.id === action.game || this.prepared === action.game) {
					throw new Refused('Das Spiel ist gerade in Gebrauch.');
				}
				this.library.remove(action.game);
		}

		this.hooks.changed();
	}

	/** Ab jetzt verfällt kein Platz mehr. */
	keepSeats(): void {
		this.people.forEach((person) => {
			if (person.reaper !== null) this.clock.cancel(person.reaper);
			person.reaper = null;
		});
	}

	private person(id: PlayerId): PersonState {
		const person = this.people.get(id);
		if (!person) throw new Refused('Diese Person ist nicht mehr dabei.');
		return person;
	}

	private configure(action: Extract<DeskAction, { do: 'configure' }>): void {
		if (action.gamemasterLink !== undefined) {
			const link = action.gamemasterLink?.trim() ? toCamLink(action.gamemasterLink) : null;
			if (action.gamemasterLink?.trim() && !link) {
				throw new Refused('Der Kamera-Link muss mit https://vdo.ninja/ beginnen.');
			}
			this.gamemaster.link = link;
		}
		if (action.gamemasterName) this.gamemaster.name = action.gamemasterName;
		if (action.targetPoints) this.targetPoints = action.targetPoints;
		if (action.scoring) this.scoring = action.scoring;
		if (action.twitch !== undefined) this.twitch = action.twitch;
		if (action.appAudio !== undefined) this.appAudio = action.appAudio;
		if (action.fairplay && action.fairplay !== this.fairplay) {
			// Die Spieler haben der alten Stufe zugestimmt.
			if (this.started) throw new Refused('Die Stufe gilt für die ganze Show.');
			this.fairplay = action.fairplay;
		}
	}

	private prepare(id: string): void {
		if (this.run) throw new Refused('Es läuft noch ein Spiel.');
		if (!this.library.get(id)) throw new Refused('Dieses Spiel ist nicht installiert.');
		this.prepared = id;
		this.result = null;
		this.phase = 'rules';
		this.teams.forEach((team) => (team.gamePoints = 0));
		this.hooks.sound('next');
	}

	/** Regeln mit den eingesetzten Einstellungen. Es braucht sie nur vor dem Spiel. */
	private rules() {
		const game = this.prepared && !this.run ? this.library.get(this.prepared) : undefined;
		if (!game) return null;
		const { settings } = this.library.settings(game.package.manifest.id)!;
		return { text: game.rules, settings };
	}

	private startGame(force: boolean, practice: boolean): void {
		const game = this.prepared ? this.library.get(this.prepared) : undefined;
		if (!game || (this.run && !this.run.practice)) throw new Refused('Wähle zuerst ein Spiel.');
		if (practice && !game.server.practice) throw new Refused('Dieses Spiel hat keine Testrunde.');

		const sizes = this.teams.map((team) => this.members(team.id).length);
		if (sizes.some((size) => !game.server.teamSizes.includes(size))) {
			throw new Refused(
				`${game.package.manifest.name} geht nur ${game.server.teamSizes
					.map((size) => `${size} gegen ${size}`)
					.join(' oder ')}.`,
			);
		}
		const blockers = this.blockers();
		if (blockers.length > 0 && !force) throw new Refused(blockers.join(' '));

		if (this.run) this.endPractice();
		this.clock.resume();
		this.createRun(game, undefined, practice ? game.server.practice : undefined, practice);
		if (!practice) this.gameNumber += 1;
		this.signals = [];
		this.phase = 'game';
		this.music = true;
	}

	/** Die Testrunde hinterlässt nichts: keine Punkte, keine Meldungen, kein Zug. */
	private endPractice(): void {
		const { journal, index } = this.run!.practice!;
		this.dropRun();
		this.journal = journal;
		this.signals = [];
		this.turn = { team: null, index };
		this.teams.forEach((team) => (team.gamePoints = 0));
		this.phase = 'rules';
	}

	private showResult(): void {
		const { run } = this;
		if (!run?.over || run.practice) throw new Refused('Das Spiel ist noch nicht entschieden.');

		const { winner } = run.over;
		const points = this.scoring === 'ascending' ? this.gameNumber : 1;

		if (winner) {
			this.remember(`Spielsieg ${this.label(this.team(winner))}`);
			this.team(winner).showPoints += points;
		}
		this.dropRun();
		this.prepared = null;
		this.result = { winner, points: winner ? points : 0 };
		this.phase =
			winner && this.started && this.team(winner).showPoints >= this.targetPoints
				? 'winner'
				: 'result';
		this.hooks.sound('win');
	}

	/** Setzt die Punkte der Runde zurück und lässt das Spiel eine Ersatzfrage nehmen. */
	private repeatRound(): void {
		const { run } = this;
		if (!run?.checkpoint || !run.instance.repeat) {
			throw new Refused('Hier gibt es keine Runde zu wiederholen.');
		}

		this.remember('Runde wiederholt');
		run.checkpoint.forEach((points, at) => (this.teams[at].gamePoints = points));
		this.closeRound();
		this.resetBuzzer();
		this.stopTimers(run);
		run.over = null;
		run.fault = null;
		this.music = true;
		this.clock.resume();
		this.guarded(() => run.instance.repeat!());
	}

	private blockers(): string[] {
		const hash = this.prepared && this.library.get(this.prepared)?.package.hash;
		const seated = this.seated();
		const names = (people: PersonState[]) => people.map((person) => person.name).join(', ');
		const list: string[] = [];

		const offline = seated.filter((person) => !person.connected);
		if (offline.length) list.push(`Nicht verbunden: ${names(offline)}.`);

		if (hash) {
			const loading = seated.filter((person) => person.connected && !person.ready.includes(hash));
			if (loading.length) list.push(`Lädt das Spiel noch: ${names(loading)}.`);
			if (this.stage.connections && !this.stage.ready.includes(hash)) {
				list.push('Die Bühne lädt das Spiel noch.');
			}
		}
		if (this.fairplay !== 'relaxed') {
			const dark = seated.filter((person) => person.connected && person.cameraStatus !== 'live');
			if (dark.length) list.push(`Ohne Kamera: ${names(dark)}.`);
		}

		return list;
	}

	// --------------------------------------------------------------- Ansichten

	view(role: Role, me: PlayerId | null): ShowView {
		const { run, round } = this;
		const person = me ? this.people.get(me) : undefined;
		const shown = run?.game ?? (this.prepared ? this.library.get(this.prepared) : undefined);
		const roundOpen = !!round && round.closedAt === null;
		// Wer auf der Bank sitzt, sieht dasselbe Bild wie das Publikum.
		const viewer: Viewer =
			role !== 'player'
				? { role }
				: person?.team
					? { role, id: person.id, team: person.team }
					: { role: 'stage' };

		return {
			role,
			me,
			phase: this.phase,
			started: this.started,
			targetPoints: this.targetPoints,
			scoring: this.scoring,
			gameNumber: this.gameNumber + (this.phase === 'rules' || run?.practice ? 1 : 0),
			teams: this.teams.map((team) => ({
				...this.toTeam(team),
				showPoints: team.showPoints,
				gamePoints: team.gamePoints,
				locked: this.buzzer.locked.has(team.id),
			})),
			people: [...this.people.values()].map((entry) => ({
				id: entry.id,
				name: entry.name,
				connected: entry.connected,
				team: entry.team,
				camera: entry.camera,
				cameraStatus: entry.cameraStatus,
				cameraShown: entry.cameraShown,
				mayStream: entry.mayStream,
			})),
			gamemaster: this.gamemaster,
			twitch: this.twitch,
			fairplay: this.fairplay,
			appAudio: this.appAudio,
			muted:
				role === 'player' && roundOpen && round.mute
					? this.seated()
							.filter(
								(entry) =>
									entry.id !== me && (round.mute === 'everyone' || entry.team !== person?.team),
							)
							.map((entry) => entry.id)
					: [],
			roundOpen,
			paused: this.clock.isPaused,
			music: this.music,
			turn: this.currentTurn(),
			buzzer: { state: this.buzzer.state, by: this.buzzer.by },
			countdown: run?.countdown
				? {
						remainingMs: this.clock.remaining(run.countdown.handle),
						totalMs: run.countdown.totalMs,
					}
				: null,
			game: shown
				? {
						id: shown.package.manifest.id,
						hash: shown.package.hash,
						name: shown.package.manifest.name,
						over: run?.over ?? null,
						practice: !!run?.practice,
						goal: Number(run?.settings.toWin) || null,
						view: run ? this.gameView(run, viewer) : null,
					}
				: null,
			result: this.result,
			roomCamera: this.fairplay === 'strict' ? (person?.roomCamera ?? null) : null,
			packages: this.library.list().map(({ id, hash }) => ({ id, hash })),
			...(role === 'gamemaster' && { desk: this.deskView(shown) }),
		};
	}

	private gameView(run: Run, viewer: Viewer): unknown {
		try {
			return run.instance.view(viewer) ?? null;
		} catch (error) {
			console.error(`Ansicht von ${run.game.package.manifest.name} fehlgeschlagen:`, error);
			run.fault ??= (error as Error).message;
			return null;
		}
	}

	private deskView(shown: InstalledGame | undefined): DeskView {
		const rules = this.rules();
		const hash = shown?.package.hash;
		const [first] = this.buzzer.last;

		return {
			joinCode: this.joinCode,
			stageKey: this.stageKey,
			games: this.library.list(),
			rulesText: rules && rulesText(rules.text, this.teamPlay, rules.settings),
			picture: this.run ? this.gameView(this.run, { role: 'stage' }) : null,
			status: Object.fromEntries(
				[...this.people.values()].map((person) => [
					person.id,
					{
						ready: !hash || person.ready.includes(hash),
						roundTrip: median(person.roundTrips),
						light: this.lightOf(person.id),
						away: this.fairplay !== 'relaxed' && person.awaySince !== null,
						roomCamera: person.roomCamera,
					},
				]),
			),
			stageConnected: this.stage.connections > 0,
			stageReady: !hash || this.stage.ready.includes(hash),
			blockers: this.phase === 'rules' ? this.blockers() : [],
			signals: this.signals.slice(-50),
			buzzes: this.buzzer.last.map((buzz) => ({
				player: buzz.player,
				behindMs: fairTime(buzz) - fairTime(first),
			})),
			fault: this.run?.fault ?? null,
			canUndo: this.journal.at(-1)?.label ?? null,
			canRepeat: !!this.run?.checkpoint && !!this.run.instance.repeat,
			canPractice: !!shown?.server.practice,
		};
	}

	// ---------------------------------------------------------------- Sichern

	/** Alles, was einen Neustart des Servers überleben muss. */
	save(): unknown {
		let game: unknown;
		try {
			game = this.run?.instance.save?.();
		} catch (error) {
			console.error('Stand des Spiels nicht lesbar:', error);
		}

		return {
			version: 1,
			people: [...this.people.values()].map(
				({ id, name, token, team, camera, roomCamera, cameraShown, mayStream }) => ({
					id,
					name,
					token,
					team,
					camera,
					roomCamera,
					cameraShown,
					mayStream,
				}),
			),
			teams: this.teams,
			phase: this.phase,
			started: this.started,
			targetPoints: this.targetPoints,
			scoring: this.scoring,
			gameNumber: this.gameNumber,
			fairplay: this.fairplay,
			twitch: this.twitch,
			appAudio: this.appAudio,
			gamemaster: { ...this.gamemaster, connected: false, cameraStatus: 'none' },
			prepared: this.prepared,
			result: this.result,
			turn: this.turn,
			joinCode: this.joinCode,
			stageKey: this.stageKey,
			run: this.run && {
				hash: this.run.game.package.hash,
				practice: !!this.run.practice,
				over: this.run.over,
				// Ohne Listen: Die liegen schon bei den Einstellungen.
				settings: Object.fromEntries(
					Object.entries(this.run.settings).filter(([, value]) => !Array.isArray(value)),
				),
				saved: game ?? null,
			},
		};
	}

	/** Setzt dort an, wo der Server aufgehört hat. Die Uhr steht, bis der Gamemaster weitermacht. */
	restore(saved: any): void {
		if (saved?.version !== 1) return;

		for (const person of saved.people) {
			this.people.set(person.id, {
				...person,
				// Ein Stand aus einer älteren Version kennt das noch nicht.
				cameraShown: person.cameraShown ?? saved.started,
				mayStream: person.mayStream ?? false,
				connected: false,
				cameraStatus: 'none',
				cameraOffSince: null,
				awaySince: null,
				ready: [],
				roundTrips: [],
				reaper: saved.started
					? null
					: this.clock.after(LOBBY_GRACE_MS, () => this.remove(person.id)),
			});
		}

		const { version: _, people: __, run, turn, ...rest } = saved;
		Object.assign(this, rest);
		this.turn = turn;

		if (!run) return;
		if (run.practice) {
			// Die Testrunde beginnt einfach neu.
			this.phase = 'rules';
			this.teams.forEach((team) => (team.gamePoints = 0));
			return;
		}

		const game = this.library.byHash(run.hash);
		try {
			if (!game) throw new Error('Paket nicht mehr installiert');
			const { team } = turn;
			this.createRun(game, run.saved ?? undefined, run.settings).over = run.over;
			this.music = !run.over;
			// Das Spiel darf den Zug beim Fortsetzen selbst setzen, sonst gilt der alte.
			this.turn.team ??= run.over ? null : team;
			this.clock.pause();
		} catch (error) {
			console.error('Das Spiel liess sich nicht fortsetzen:', error);
			this.run = null;
			this.phase = 'pause';
			this.prepared = null;
		}
	}
}
