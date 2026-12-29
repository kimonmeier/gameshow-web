import { isDeepStrictEqual } from 'node:util';
import { toCamLink } from 'gameshow-lib/camera';
import type { FairplayLevel, ValueChange, ValueGroup } from 'gameshow-lib/protocol';
import type { Viewer } from 'gameshow-sdk';
import type { Field } from 'gameshow-sdk/settings';
import { sideName } from 'gameshow-sdk/label';
import {
	bool,
	choice,
	int,
	list,
	location,
	num,
	object,
	orNone,
	player,
	problemOf,
	team,
	text,
	value,
	type Shape,
	type Value,
} from 'gameshow-sdk/values';
import type { Clock } from './Clock';
import type { Library } from './library';
import { Refused } from './refused';
import type { Show } from './show';

/** `live`: Der Wert läuft von selbst weiter, etwa eine Uhr. */
type Entry = Value & { live?: boolean };
interface Group {
	id: string;
	title: string;
	values: Record<string, Entry>;
}

const LEVELS: FairplayLevel[] = ['relaxed', 'normal', 'strict'];
const CAMERA = choice({ none: 'aus', starting: 'startet', live: 'sendet', failed: 'gestört' });
const KEY: Shape = { type: 'text', pattern: '^\\w{8,64}$', secret: true };
const STREAM = object({ id: ['Kennung', KEY], password: ['Passwort', KEY] });
const NAME: Shape = { type: 'text', pattern: '^(?=.*\\S).{1,40}$' };
const MAX_UNDO = 20;

const plain = (input: unknown) => JSON.parse(JSON.stringify(input ?? null));
const seconds = (ms: number) => Math.round(ms / 100) / 10;

/** Ein Feld eines Objekts als Wert. */
const field = <T extends object, K extends keyof T>(
	label: string,
	shape: Shape,
	target: T,
	key: K,
	help?: string,
): Value =>
	value(
		label,
		shape,
		() => target[key],
		(next) => (target[key] = next),
		help,
	);

function shapeOf(setting: Field): Shape | null {
	switch (setting.type) {
		case 'number':
			return num(setting.min, setting.max, setting.unit);
		case 'boolean':
			return bool;
		case 'text':
			return text;
		case 'select':
			return { type: 'choice', options: setting.options };
		case 'location':
			return location;
		default:
			return null;
	}
}

/**
 * Lässt den Gamemaster jeden Wert der laufenden Show lesen und ändern. Eine
 * Änderung gilt ganz oder gar nicht: Passt etwas nicht, bleibt alles beim Alten.
 */
export class Expert {
	private history: { label: string; changes: ValueChange[] }[] = [];

	constructor(
		private readonly show: Show,
		private readonly clock: Clock,
		private readonly library: Library,
	) {}

	get canUndo(): string | null {
		return this.history.at(-1)?.label ?? null;
	}

	/** Ein neues Spiel beginnt, alte Änderungen passen nicht mehr dazu. */
	forget(): void {
		this.history = [];
	}

	read(): ValueGroup[] {
		return this.groups().map(({ id, title, values }) => ({
			id,
			title,
			values: Object.entries(values).map(([key, { label, help, shape, live, get }]) => ({
				key,
				label,
				help,
				shape,
				live,
				value: plain(get()),
			})),
		}));
	}

	change(changes: ValueChange[]): void {
		const { labels, reverse } = this.apply(changes);
		if (labels.length === 0) return;
		const label = labels.length > 1 ? `${labels.length} Werte` : labels[0];
		this.history = [...this.history, { label, changes: reverse }].slice(-MAX_UNDO);
	}

	undo(): void {
		const entry = this.history.pop();
		if (!entry) throw new Refused('Es gibt nichts zurückzunehmen.');
		this.apply(entry.changes);
	}

	private apply(changes: ValueChange[]): { labels: string[]; reverse: ValueChange[] } {
		const { show } = this;
		const groups = this.groups();
		const known = {
			players: show.seated().map(({ id }) => id as string),
			teams: show.teams.map(({ id }) => id as string),
		};

		const steps = changes.map((change) => {
			const group = groups.find(({ id }) => id === change.group);
			const entry =
				group && Object.hasOwn(group.values, change.key) ? group.values[change.key] : undefined;
			if (!group || !entry) throw new Refused('Einen dieser Werte gibt es nicht mehr.');

			const label = `${group.title}: ${entry.label}`;
			const old = plain(entry.get());
			// Sonst würde eine alte Ansicht überschreiben, was inzwischen geschehen ist.
			if (!entry.live && !isDeepStrictEqual(old, plain(change.before))) {
				throw new Refused(`«${label}» hat sich inzwischen geändert. Schau den neuen Wert an.`);
			}
			const problem = problemOf(entry.shape, plain(change.value), known, `«${label}»`);
			if (problem) throw new Refused(problem);
			return { change, entry, label, old, next: plain(change.value) };
		});

		const points = show.points();
		const before = { fairplay: show.fairplay };
		const done: typeof steps = [];
		try {
			for (const step of steps) {
				done.push(step);
				step.entry.set(structuredClone(step.next));
			}
			this.verify(before.fairplay);
		} catch (error) {
			for (const { entry, old } of done.reverse()) {
				try {
					entry.set(old);
				} catch (failure) {
					console.error('Wert liess sich nicht zurücksetzen:', failure);
				}
			}
			throw error instanceof Refused
				? error
				: new Refused(`Damit käme das Spiel nicht zurecht: ${(error as Error).message}`);
		}

		show.expertChanged(points);
		return {
			labels: steps.map(({ label }) => label),
			reverse: steps.map(({ change, entry, old }) => ({
				group: change.group,
				key: change.key,
				before: plain(entry.get()),
				value: old,
			})),
		};
	}

	/** Prüft den ganzen Stand, bevor ihn jemand zu sehen bekommt. */
	private verify(fairplay: FairplayLevel): void {
		const { show } = this;
		const { run, phase } = show;

		if (!!run !== (phase === 'game')) {
			throw new Refused(
				run
					? 'Es läuft ein Spiel. Beende es zuerst, dann kannst du die Ansicht wechseln.'
					: 'Es läuft kein Spiel. Starte es über den Reiter «Show».',
			);
		}
		if (show.prepared && !this.library.get(show.prepared)) {
			throw new Refused('Das vorbereitete Spiel ist nicht installiert.');
		}
		if (phase === 'rules' && !show.prepared) throw new Refused('Für die Regeln fehlt ein Spiel.');
		if (phase === 'result' && !show.result) throw new Refused('Es gibt noch kein Ergebnis.');
		if (phase === 'winner' && !show.teams.some((t) => t.showPoints >= show.targetPoints)) {
			throw new Refused('Noch hat niemand genug Punkte.');
		}
		if (show.started && LEVELS.indexOf(show.fairplay) > LEVELS.indexOf(fairplay)) {
			throw new Refused(
				'Strenger geht es erst in der nächsten Show: Dem haben die Spieler nicht zugestimmt.',
			);
		}
		if ((show.buzzer.state === 'taken') !== !!show.buzzer.by) {
			throw new Refused('Zu «gebuzzert» gehört eine Person, sonst keine.');
		}

		const sizes = show.teams.map(({ id }) => show.members(id).length);
		if (sizes.some((size) => size > 2))
			throw new Refused('Auf jeder Seite spielen höchstens zwei Personen.');
		if (!run) return;
		if (sizes.some((size) => !run.game.server.teamSizes.includes(size))) {
			throw new Refused('Mit dieser Aufteilung geht das laufende Spiel nicht.');
		}

		const viewers: Viewer[] = [
			{ role: 'stage' },
			{ role: 'gamemaster' },
			...show.seated().map(({ id, team }) => ({ role: 'player' as const, id, team: team! })),
		];
		for (const viewer of viewers) JSON.stringify(run.instance.view(viewer));
		run.instance.save?.();
	}

	private groups(): Group[] {
		return [
			...this.gameGroups(),
			this.showGroup(),
			...this.teamGroups(),
			...this.peopleGroups(),
			this.roundGroup(),
			this.gamemasterGroup(),
		];
	}

	private gameGroups(): Group[] {
		const { show, clock, library } = this;
		const { run } = show;
		if (!run) return [];
		const { manifest } = run.game.package;

		const time: Record<string, Entry> = {};
		if (run.countdown) {
			const { countdown } = run;
			time.countdown = {
				...value(
					'Restzeit',
					num(0, 3600, 's'),
					() => seconds(clock.remaining(countdown.handle)),
					(next) => {
						clock.setRemaining(countdown.handle, next * 1000);
						countdown.totalMs = Math.max(countdown.totalMs, next * 1000);
					},
				),
				live: true,
			};
		}
		[...run.timers]
			.filter((handle) => handle !== run.countdown?.handle)
			.forEach((handle, at) => {
				time[`timer${at}`] = {
					...value(
						at ? `Noch ein Schritt in (${at + 1})` : 'Nächster Schritt in',
						num(0, 3600, 's'),
						() => seconds(clock.remaining(handle)),
						(next) => clock.setRemaining(handle, next * 1000),
						'Was das Spiel danach von selbst tut, etwa ein Feld aufdecken.',
					),
					live: true,
				};
			});

		const settings: Record<string, Entry> = {};
		const info = library.settings(manifest.id);
		for (const setting of run.game.server.settings) {
			const shape = shapeOf(setting);
			if (shape) {
				settings[setting.key] = field(
					setting.label,
					shape,
					run.settings,
					setting.key,
					setting.help,
				);
			} else if (setting.type === 'list') {
				const items = (info?.settings[setting.key] ?? []) as Record<string, unknown>[];
				settings[`used-${setting.key}`] = value(
					`${setting.label}: schon gespielt`,
					list(
						bool,
						items.map(
							(item, at) =>
								(Object.values(item).find((part) => typeof part === 'string' && part) as string) ??
								`Eintrag ${at + 1}`,
						),
					),
					() => library.settings(manifest.id)?.used[setting.key] ?? [],
					(flags: boolean[]) => library.setUsed(manifest.id, setting.key, flags),
				);
			}
		}

		return [
			{
				id: 'game',
				title: manifest.name,
				values: {
					...time,
					...run.instance.values?.(),
				},
			},
			{
				id: 'run',
				title: 'Spielablauf',
				values: {
					over: field(
						'Spiel entschieden',
						orNone(object({ winner: ['Sieger', orNone(team)] })),
						run,
						'over',
						'Ohne Eintrag geht das Spiel weiter.',
					),
					checkpoint: field(
						'Punkte beim Beginn der Runde',
						orNone(
							list(
								int(),
								show.teams.map(({ name }) => name),
							),
						),
						run,
						'checkpoint',
						'Darauf setzt «Runde wiederholen» zurück.',
					),
					fault: field('Fehlermeldung', orNone(text), run, 'fault'),
				},
			},
			{ id: 'settings', title: 'Einstellungen dieses Spiels', values: settings },
		];
	}

	private showGroup(): Group {
		const { show, clock, library } = this;
		const games = Object.fromEntries(library.list().map(({ id, name }) => [id, name]));
		return {
			id: 'show',
			title: 'Show',
			values: {
				phase: field(
					'Ansicht',
					choice({
						lobby: 'Warteraum',
						pause: 'Pause',
						rules: 'Regeln',
						game: 'Spiel',
						result: 'Ergebnis',
						scores: 'Punktestand',
						winner: 'Gesamtsieg',
					}),
					show,
					'phase',
				),
				started: value(
					'Show gestartet',
					bool,
					() => show.started,
					(next) => {
						show.started = next;
						if (next) show.keepSeats();
					},
				),
				paused: value(
					'Uhr angehalten',
					bool,
					() => clock.isPaused,
					(next) => (next ? clock.pause() : clock.resume()),
				),
				gameNumber: field('Nummer des Spiels', int(), show, 'gameNumber'),
				targetPoints: field('Punkte zum Gesamtsieg', int(1, 200), show, 'targetPoints'),
				scoring: field(
					'Wertung',
					choice({ ascending: 'Spiel 4 zählt vier Punkte', single: 'jedes Spiel zählt einen' }),
					show,
					'scoring',
				),
				prepared: field('Vorbereitetes Spiel', orNone(choice(games)), show, 'prepared'),
				result: field(
					'Letztes Ergebnis',
					orNone(object({ winner: ['Sieger', orNone(team)], points: ['Punkte', int()] })),
					show,
					'result',
				),
				fairplay: field(
					'Fairplay-Stufe',
					choice({ relaxed: 'Locker', normal: 'Normal', strict: 'Streng' }),
					show,
					'fairplay',
				),
				appAudio: field('Ton über die App', bool, show, 'appAudio'),
				music: field('Musik', bool, show, 'music'),
				twitch: field('Twitch-Kanal', { type: 'text', pattern: '^\\w{0,25}$' }, show, 'twitch'),
				joinCode: field(
					'Beitrittscode',
					{ type: 'text', pattern: '^[A-Z0-9]{4,12}$', secret: true },
					show,
					'joinCode',
				),
				stageKey: field('Schlüssel der Bühne', KEY, show, 'stageKey'),
			},
		};
	}

	private teamGroups(): Group[] {
		return this.show.teams.map((entry, at) => ({
			id: `team-${entry.id}`,
			title:
				this.show.members(entry.id).length === 1
					? `${sideName(entry)}: ${this.show.label(entry)}`
					: this.show.label(entry),
			values: {
				name: field('Teamname', NAME, entry, 'name', 'Erscheint erst ab zwei Personen.'),
				color: field(
					'Farbe',
					{ type: 'text', pattern: '^#[0-9a-fA-F]{6}$' },
					entry,
					'color',
					'Als #rrggbb.',
				),
				gamePoints: field('Punkte im Spiel', int(), entry, 'gamePoints'),
				showPoints: field('Punkte in der Show', int(), entry, 'showPoints'),
				turnIndex: field(
					'Züge bisher',
					int(),
					this.show.turn.index,
					at,
					'Bestimmt bei zwei Personen, wer als Nächstes dran ist.',
				),
			},
		}));
	}

	private peopleGroups(): Group[] {
		const { show, clock } = this;
		const since = (person: object, key: string): [() => boolean, (next: boolean) => void] => {
			const target = person as Record<string, number | null>;
			return [() => target[key] !== null, (next) => (target[key] = next ? clock.now() : null)];
		};
		return [...show.people.values()].map((person) => ({
			id: `person-${person.id}`,
			title: person.name,
			values: {
				name: field('Name', NAME, person, 'name'),
				team: field(
					show.teamPlay ? 'Team' : 'Seite',
					orNone(team),
					person,
					'team',
					'Leer heisst Ersatzbank.',
				),
				connected: field(
					'Verbunden',
					bool,
					person,
					'connected',
					'Ändert nur, was der Server glaubt, nicht die Leitung.',
				),
				cameraStatus: field('Kamera', CAMERA, person, 'cameraStatus'),
				cameraShown: field('Kamera eingeblendet', bool, person, 'cameraShown'),
				mayStream: field('Darf den Bildschirm teilen', bool, person, 'mayStream'),
				away: value('Nicht im Spielfenster', bool, ...since(person, 'awaySince')),
				cameraOff: value('Kamera fehlt in der Runde', bool, ...since(person, 'cameraOffSince')),
				roundTrips: {
					...field('Letzte Laufzeiten', list(num(0, 60_000, 'ms')), person, 'roundTrips'),
					live: true,
				},
				ready: field(
					'Geladene Spiele',
					{ type: 'list', item: text, unique: true },
					person,
					'ready',
					'Kennungen der Pakete.',
				),
				camera: field(
					'Kanal der Kamera',
					STREAM,
					person,
					'camera',
					'Eine Änderung startet das Bild neu.',
				),
				roomCamera: field('Kanal der Raumkamera', STREAM, person, 'roomCamera'),
			},
		}));
	}

	private roundGroup(): Group {
		const { show, clock } = this;
		const { buzzer, round, turn } = show;
		return {
			id: 'round',
			title: 'Runde, Zug und Buzzer',
			values: {
				turn: field('Am Zug', orNone(team), turn, 'team'),
				buzzerState: value(
					'Buzzer',
					choice({ closed: 'zu', open: 'offen', taken: 'gebuzzert' }),
					() => buzzer.state,
					(next) => {
						if (buzzer.wait !== null) clock.cancel(buzzer.wait);
						Object.assign(buzzer, { state: next, wait: null, pending: [] });
					},
					'Im Spiel wirkt ein Buzz nur, wenn das Spiel gerade darauf wartet.',
				),
				buzzerBy: field('Gebuzzert hat', orNone(player), buzzer, 'by'),
				buzzerLocked: value(
					'Vom Buzzer gesperrt',
					{ type: 'list', item: team, unique: true },
					() => [...buzzer.locked],
					(teams) => (buzzer.locked = new Set(teams)),
				),
				buzzes: field(
					'Letzte Buzzes',
					list(
						object({
							player: ['Person', player],
							arrivedAt: ['Ankunft', num(0, undefined, 'ms')],
							roundTrip: ['Laufzeit', num(0, 60_000, 'ms')],
						}),
					),
					buzzer,
					'last',
				),
				...(round && {
					roundOpen: value(
						'Verdeckte Runde läuft',
						bool,
						() => round.closedAt === null,
						(next) => (round.closedAt = next ? null : clock.now()),
					),
					roundNumber: field('Nummer der Runde', int(), round, 'number'),
					mute: value(
						'Stumm für die Spieler',
						orNone(choice({ opponents: 'die Gegner', everyone: 'alle anderen' })),
						() => round.mute ?? null,
						(next) => (round.mute = next ?? undefined),
					),
					correct: field(
						'Lagen richtig',
						{ type: 'list', item: player, unique: true },
						round,
						'correct',
					),
				}),
				rounds: field('Runden bisher', int(), show, 'rounds'),
				signals: value(
					'Fairplay-Meldungen',
					list(
						object({
							id: ['Nummer', int(0, 1e9)],
							player: ['Person', player],
							kind: [
								'Meldung',
								choice({
									'left-window': 'Fenster verlassen',
									'too-fast': 'zu schnell gebuzzert',
									pasted: 'Text eingefügt',
									'camera-off': 'ohne Kamerabild',
									'connection-jump': 'langsame Leitung',
								}),
							],
							ms: ['Dauer', orNone(num(0, undefined, 'ms'))],
							at: ['Zeitpunkt', num(0, undefined, 'ms')],
							round: ['Runde', int()],
						}),
					),
					() => show.signals.map((signal) => ({ ...signal, ms: signal.ms ?? null })),
					(next) => {
						if (new Set(next.map(({ id }) => id)).size < next.length) {
							throw new Refused('Zwei Meldungen haben dieselbe Nummer.');
						}
						show.signals = next.map(({ ms, ...rest }) => ({ ...rest, ...(ms !== null && { ms }) }));
					},
				),
			},
		};
	}

	private gamemasterGroup(): Group {
		const { gamemaster, stage } = this.show;
		return {
			id: 'gamemaster',
			title: 'Gamemaster und Bühne',
			values: {
				name: field('Name', NAME, gamemaster, 'name'),
				cameraStatus: field('Kamera', CAMERA, gamemaster, 'cameraStatus'),
				link: value(
					'Eigener Kamera-Link',
					orNone(text),
					() => gamemaster.link,
					(next) => {
						const link = next && toCamLink(next);
						if (next && !link) {
							throw new Refused('Der Kamera-Link muss mit https://vdo.ninja/ beginnen.');
						}
						gamemaster.link = link;
					},
				),
				camera: field('Kanal der Kamera', STREAM, gamemaster, 'camera'),
				connected: field('Gamemaster verbunden', bool, gamemaster, 'connected'),
				stageConnections: field('Verbundene Bühnen', int(0, 100), stage, 'connections'),
				stageReady: field(
					'Geladene Spiele der Bühne',
					{ type: 'list', item: text, unique: true },
					stage,
					'ready',
				),
			},
		};
	}
}
