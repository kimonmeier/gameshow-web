import type { GameContext, MessageRule, PlayerId, TeamId } from 'gameshow-sdk';
import type { Field } from 'gameshow-sdk/settings';
import {
	bool,
	choice,
	int,
	list,
	orNone,
	player,
	setValue,
	team,
	value,
	type Value,
} from 'gameshow-sdk/values';
import { z } from 'zod';

/**
 * Ablauf für Spiele, in denen reihum etwas genannt wird: Der Gamemaster klickt an, was
 * stimmt, und gibt damit weiter. Wer nichts mehr weiss, verliert die Runde. Auch ist die
 * Zeit um, entscheidet er, ob es noch gilt.
 */
export type RelayStep = 'waiting' | 'topic' | 'turn' | 'failed' | 'complete' | 'solved';

export interface RelaySettings {
	toWin: number;
	turnSeconds: number;
}
export interface RelayView {
	number: number;
	/** `topic`: Das Thema steht da. `failed`: Jemand ist raus. `complete`: Alles gefunden. */
	step: RelayStep;
	/** Wer dran ist, vor der ersten Runde wer beginnt. */
	starter: TeamId | null;
	/** Von wem ein Eintrag stammt. */
	taken: (PlayerId | null)[];
	/** Einträge, die der Gamemaster danach aufgedeckt hat. */
	opened: number[];
	/** Die Zeit für diesen Zug ist um. */
	late: boolean;
	/** Wer die Runde verloren hat. */
	loser: PlayerId | null;
	/** Das Ergebnis ist gezeigt, samt Ton und Punkt. */
	result: boolean;
	winner: TeamId | null;
	drums: number;
	toWin: number;
	left: number;
}
export interface RelaySaved {
	number: number;
}

interface Hooks {
	/** Zieht das nächste Thema. `false`: Es gibt keines mehr. */
	begin(): boolean;
	/** Wie viele Einträge es gibt. */
	size(): number;
	/** Gibt es diesen Eintrag überhaupt? */
	allowed?(at: number): boolean;
	left(): number;
}

export const relayFields = (toWin: number, seconds: number): Field[] => [
	{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: toWin, min: 1, max: 20 },
	{
		key: 'turnSeconds',
		label: 'Zeit pro Antwort',
		type: 'number',
		unit: 's',
		default: seconds,
		min: 3,
		max: 120,
	},
];

export const relayMessages = {
	NEXT: { from: 'gamemaster', schema: z.undefined() },
	/** Das erste Team ist dran. */
	START: { from: 'gamemaster', schema: z.undefined() },
	/** Dieser Eintrag wurde genannt. Nach der Runde deckt es ihn nur auf. */
	TAKE: { from: 'gamemaster', schema: z.number().int().min(0).max(200) },
	/** Falsch, doppelt oder zu spät. */
	FAIL: { from: 'gamemaster', schema: z.undefined() },
	DRUM: { from: 'gamemaster', schema: z.undefined() },
	RESULT: { from: 'gamemaster', schema: z.undefined() },
	/** Deckt alle übrigen Einträge auf. */
	OPEN: { from: 'gamemaster', schema: z.undefined() },
} satisfies Record<string, MessageRule>;

export function createRelay(
	ctx: GameContext,
	settings: RelaySettings,
	hooks: Hooks,
	saved?: RelaySaved,
) {
	const opened = new Set<number>();
	let taken: (PlayerId | null)[] = [];
	let number = saved?.number ?? 0;
	let step: RelayStep = 'waiting';
	let late = false;
	let loser: PlayerId | null = null;
	let result = false;
	let winner: TeamId | null = null;
	let drums = 0;
	let stop = () => {};

	const allowed = (at: number) => at < hooks.size() && (hooks.allowed?.(at) ?? true);
	const free = () => taken.map((_, at) => at).filter((at) => !taken[at] && allowed(at));
	const leader = () => ctx.teams.all().find(({ id }) => ctx.teams.points(id) >= settings.toWin);
	/** Die Teams beginnen abwechselnd. */
	const starter = () => ctx.teams.all()[Math.max(number - 1, 0) % 2].id;

	function next() {
		const first = leader();
		if (first) return ctx.finish(first.id);
		stop();
		ctx.turn.stop();
		if (!hooks.begin()) return ctx.finish();
		number += 1;
		step = 'topic';
		taken = Array.from({ length: hooks.size() }, () => null);
		opened.clear();
		late = false;
		loser = null;
		result = false;
		winner = null;
		ctx.sound('question');
	}
	function start() {
		step = 'turn';
		ctx.round.open();
		ctx.turn.give(starter());
		wait();
	}
	function wait() {
		stop();
		late = false;
		stop = ctx.clock.countdown(settings.turnSeconds * 1000, () => (late = true));
	}
	function end(next: RelayStep) {
		stop();
		step = next;
		ctx.turn.stop();
		ctx.round.close();
	}
	function take(at: number) {
		if (!allowed(at) || taken[at]) return;
		if (step !== 'turn') {
			if (opened.has(at)) return;
			opened.add(at);
			return ctx.sound('flip');
		}
		taken[at] = ctx.turn.current();
		ctx.sound('place');
		if (!free().length) return end('complete');
		ctx.turn.next();
		wait();
	}
	function fail() {
		loser = ctx.turn.current();
		end('failed');
	}
	function reveal() {
		result = true;
		step = 'solved';
		winner = loser && ctx.teams.other(ctx.teams.of(loser).id).id;
		ctx.sound(winner ? 'wrong' : 'right');
		if (winner) ctx.teams.addPoints(winner, 1);
	}

	return {
		onMessage(type: string, payload: unknown): void {
			const after = step === 'failed' || step === 'complete' || step === 'solved';
			if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
			else if (type === 'START' && step === 'topic') start();
			else if (type === 'TAKE' && (step === 'turn' || after)) take(payload as number);
			else if (type === 'FAIL' && step === 'turn') fail();
			else if (type === 'DRUM' && (step === 'failed' || step === 'complete')) {
				drums += 1;
				ctx.sound('suspense');
			} else if (type === 'RESULT' && (step === 'failed' || step === 'complete')) reveal();
			else if (type === 'OPEN' && after) {
				const rest = free().filter((at) => !opened.has(at));
				for (const at of rest) opened.add(at);
				if (rest.length) ctx.sound('reveal');
			}
		},
		repeat() {
			number = Math.max(number - 1, 0);
			next();
		},
		/** Ist der Eintrag für alle zu sehen? */
		seen: (at: number) => !!taken[at] || opened.has(at),
		view: (): RelayView => ({
			number,
			step,
			starter: step === 'waiting' ? null : starter(),
			taken,
			opened: [...opened].sort((a, b) => a - b),
			late,
			loser,
			result,
			winner,
			drums,
			toWin: settings.toWin,
			left: leader() ? 0 : hooks.left(),
		}),
		save: (): RelaySaved => ({
			number: step === 'waiting' || step === 'solved' ? number : number - 1,
		}),
		values: (): Record<string, Value> => ({
			number: value(
				'Nummer der Runde',
				int(),
				() => number,
				(next) => (number = next),
			),
			step: value(
				'Abschnitt',
				choice({
					waiting: 'noch kein Thema',
					topic: 'Thema ist zu sehen',
					turn: 'es wird genannt',
					failed: 'jemand ist raus',
					complete: 'alles gefunden',
					solved: 'aufgelöst',
				}),
				() => step,
				(next) => (step = next),
			),
			taken: value(
				'Genannt von',
				list(orNone(player)),
				() => taken,
				(next: (PlayerId | null)[]) => {
					if (next.length !== taken.length) throw new Error('Die Anzahl Einträge steht fest.');
					taken = next;
				},
			),
			opened: setValue('Vom Gamemaster aufgedeckt', int(0, 200), opened, 'Gezählt ab 0'),
			late: value(
				'Zeit ist um',
				bool,
				() => late,
				(next) => (late = next),
			),
			loser: value(
				'Ist raus',
				orNone(player),
				() => loser,
				(next) => (loser = next),
			),
			result: value(
				'Ergebnis ist gezeigt',
				bool,
				() => result,
				(next) => (result = next),
			),
			winner: value(
				'Punkt für',
				orNone(team),
				() => winner,
				(next) => (winner = next),
			),
		}),
	};
}
