import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import {
	choice,
	int,
	list,
	orNone,
	player,
	playerValue,
	team,
	text,
	value,
} from 'gameshow-sdk/values';
import { z } from 'zod';
import { OPS, SIGNS, calculate, fits, format, parse, type Op, type Task } from '../task';
import tasks from './tasks.json';

interface Settings {
	tasks: { task: string }[];
	seconds: number;
	toWin: number;
}
export type Draft = (Op | null)[];
export type Step = 'waiting' | 'open' | 'closed' | 'buzzed' | 'checking' | 'solved';
export interface View {
	task: Pick<Task, 'numbers' | 'groups' | 'target'> | null;
	number: number;
	step: Step;
	/** Die eigenen Zeichen beim Eintippen. Bei allen anderen leer. */
	mine: Draft;
	/** Entwürfe aller, nur beim Gamemaster. */
	drafts: { player: PlayerId; ops: Draft }[] | null;
	answering: PlayerId | null;
	/** Zeichen der Person, die gebuzzert hat. */
	answer: Draft | null;
	/** Was dabei herauskommt. Null heisst: durch null geteilt. */
	result: number | null;
	right: boolean;
	/** Vor der Auflösung nur beim Gamemaster. */
	solution: Op[] | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

/** So lange rechnet das Bild nach. So lang ist auch der Trommelwirbel. */
const CHECK_MS = 1_250;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'seconds',
			label: 'Zeit pro Rechnung',
			type: 'number',
			unit: 's',
			default: 60,
			min: 10,
			max: 300,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 7, min: 1, max: 20 },
		{
			key: 'tasks',
			label: 'Rechnungen',
			help: 'Nur diese kommen dran, von oben nach unten. Das Ergebnis rechnet die App aus, es muss eine ganze Zahl sein.',
			type: 'list',
			min: 1,
			default: tasks,
			fields: [{ key: 'task', label: 'Rechnung', type: 'text', placeholder: '(9 × 8) + 6' }],
		},
	],
	check: ({ tasks }) =>
		tasks.flatMap(({ task }, at) => {
			try {
				parse(task);
				return [];
			} catch (error) {
				return `Rechnung ${at + 1}, «${task}»: ${(error as Error).message}`;
			}
		}),
	practice: { tasks: [{ task: '2 + 3 − 1' }] },
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		CHECK: { from: 'gamemaster', schema: z.undefined() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
		FILL: { from: 'player', schema: z.array(z.enum(OPS).nullable()).max(4) },
	},

	create(ctx, settings, saved?: { number: number }) {
		const drafts = new Map<PlayerId, Draft>();
		let task: Task | null = null;
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let answering: PlayerId | null = null;
		let winner: TeamId | null = null;
		let stopClock = () => {};

		const empty = (): Draft => task?.solution.map(() => null) ?? [];
		const draftOf = (id: PlayerId) => drafts.get(id) ?? empty();
		const complete = (ops: Draft): ops is Op[] => ops.length > 0 && !ops.includes(null);
		const right = () => {
			const ops = answering ? draftOf(answering) : [];
			return !!task && complete(ops) && fits(task, ops);
		};

		function next() {
			const drawn = ctx.draw<{ task: string }>('tasks');
			if (!drawn) return ctx.finish();
			number += 1;
			task = parse(drawn.task);
			drafts.clear();
			answering = null;
			winner = null;
			step = 'open';
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, close);
			ctx.buzzer.open(
				(id) => {
					stopClock();
					answering = id;
					step = 'buzzed';
				},
				// Wer noch Lücken hat, ist nicht fertig.
				{ ready: (id) => complete(draftOf(id)) },
			);
		}

		/** Die Zeit ist um. Die Lösung zeigt der Gamemaster. */
		function close() {
			step = 'closed';
			ctx.buzzer.close();
			ctx.round.close();
		}

		function check() {
			if (step !== 'buzzed') return;
			step = 'checking';
			ctx.round.close(answering && right() ? [answering] : []);
			ctx.sound('suspense');
			ctx.clock.after(CHECK_MS, () => {
				const own = ctx.teams.of(answering!).id;
				ctx.sound(right() ? 'right' : 'wrong');
				end(right() ? own : ctx.teams.other(own).id);
			});
		}

		function end(team: TeamId | null) {
			stopClock();
			ctx.buzzer.close();
			ctx.round.close();
			step = 'solved';
			winner = team;
			if (!team) return;
			ctx.teams.addPoints(team, 1);
			if (ctx.teams.points(team) >= settings.toWin) ctx.finish(team);
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				if (type === 'CHECK') check();
				if (type === 'SKIP' && (step === 'open' || step === 'closed')) {
					ctx.sound('reveal');
					end(null);
				}
				if (type === 'FILL' && player && step === 'open') {
					const ops = payload as Draft;
					if (ops.length === task?.solution.length) drafts.set(player, ops);
				}
			},
			repeat() {
				number = Math.max(number - 1, 0);
				next();
			},
			view(viewer): View {
				const master = viewer.role === 'gamemaster';
				const answer = answering ? draftOf(answering) : null;
				const result =
					task && answer && complete(answer) && (step === 'solved' || master)
						? calculate(task, answer)
						: null;
				return {
					task: task && { numbers: task.numbers, groups: task.groups, target: task.target },
					number,
					step,
					mine: viewer.role === 'player' && step === 'open' ? draftOf(viewer.id) : empty(),
					drafts: master ? [...drafts].map(([player, ops]) => ({ player, ops })) : null,
					answering,
					answer,
					result: result !== null && Number.isFinite(result) ? result : null,
					right: (step === 'solved' || master) && right(),
					solution: task && (step === 'solved' || master) ? task.solution : null,
					winner,
					toWin: settings.toWin,
					left: ctx.remaining('tasks'),
				};
			},
			// Eine angefangene Rechnung kommt nach einem Neustart neu.
			save: () => ({ number: step === 'waiting' || step === 'solved' ? number : number - 1 }),
			values: () => ({
				task: value(
					'Rechnung mit Lösung',
					orNone(text),
					() => task && format(task, task.solution),
					(next) => {
						const count = task?.solution.length;
						task = next === null ? null : parse(next);
						if (task?.solution.length !== count) drafts.clear();
					},
					'Zum Beispiel (9 × 8) + 6. Das Ergebnis rechnet die App selbst aus.',
				),
				number: value(
					'Nummer der Rechnung',
					int(),
					() => number,
					(next) => (number = next),
				),
				step: value(
					'Abschnitt',
					choice({
						waiting: 'noch keine Rechnung',
						open: 'Zeichen einsetzen',
						closed: 'die Zeit ist um',
						buzzed: 'jemand hat gebuzzert',
						checking: 'es wird nachgerechnet',
						solved: 'nachgerechnet',
					}),
					() => step,
					(next) => (step = next),
				),
				drafts: playerValue(
					'Eingesetzte Zeichen',
					list(orNone(choice(SIGNS)), task?.solution.map((_, i) => `Zeichen ${i + 1}`) ?? []),
					drafts,
				),
				answering: value(
					'Hat gebuzzert',
					orNone(player),
					() => answering,
					(next) => (answering = next),
				),
				winner: value(
					'Punkt für',
					orNone(team),
					() => winner,
					(next) => (winner = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
