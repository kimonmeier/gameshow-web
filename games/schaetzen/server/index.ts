import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import {
	choice,
	int,
	list,
	num,
	object,
	orNone,
	player,
	playerValue,
	setValue,
	team,
	text,
	value,
} from 'gameshow-sdk/values';
import { z } from 'zod';
import questions from './questions.json';

interface Question {
	question: string;
	answer: number;
	unit: string;
	decimals: number;
}
interface Settings {
	questions: Question[];
	seconds: number;
	toWin: number;
}
export type Step = 'waiting' | 'open' | 'closed' | 'solution';
export interface View {
	question: string | null;
	unit: string;
	decimals: number;
	number: number;
	/** `closed`: Alle sind fertig, der Gamemaster zeigt die Schätzungen einzeln. */
	step: Step;
	/** Wer abgegeben hat, nie was. */
	locked: PlayerId[];
	mine: number | null;
	/** Was der Gamemaster schon gezeigt hat. Er selbst sieht alle. */
	guesses: { player: PlayerId; value: number }[];
	/** Wessen Schätzung schon zu sehen ist. */
	shown: PlayerId[];
	/** Vor der Auflösung nur beim Gamemaster. */
	answer: number | null;
	nearest: PlayerId[];
	winners: TeamId[];
	toWin: number;
	left: number;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'seconds',
			label: 'Zeit pro Frage',
			type: 'number',
			unit: 's',
			default: 20,
			min: 5,
			max: 180,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 3, min: 1, max: 20 },
		{
			key: 'questions',
			label: 'Fragen',
			type: 'list',
			min: 1,
			default: questions,
			fields: [
				{ key: 'question', label: 'Frage', type: 'text' },
				{ key: 'answer', label: 'Lösung', type: 'number', step: 0.001 },
				{ key: 'unit', label: 'Einheit', type: 'text', optional: true },
				{ key: 'decimals', label: 'Nachkommastellen', type: 'number', default: 0, min: 0, max: 3 },
			],
		},
	],
	practice: {
		questions: [
			{ question: 'Wie viele Felder hat ein Schachbrett?', answer: 64, unit: 'Felder', decimals: 0 },
		],
	},
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		CLOSE: { from: 'gamemaster', schema: z.undefined() },
		SHOW: { from: 'gamemaster', schema: z.string() },
		ANSWER: { from: 'gamemaster', schema: z.undefined() },
		/** Entwurf. Läuft die Zeit ab, zählt der letzte. */
		GUESS: { from: 'player', schema: z.number().min(-1e15).max(1e15).nullable() },
		LOCK: { from: 'player', schema: z.undefined() },
	},

	create(ctx, settings, saved?: { number: number }) {
		const guesses = new Map<PlayerId, number>();
		const locked = new Set<PlayerId>();
		const shown = new Set<PlayerId>();
		let question: Question | undefined;
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let nearest: PlayerId[] = [];
		let winners: TeamId[] = [];
		let stopClock = () => {};

		function next() {
			const drawn = ctx.draw<Question>('questions');
			if (!drawn) return ctx.finish();
			question = drawn;
			number += 1;
			guesses.clear();
			locked.clear();
			shown.clear();
			nearest = [];
			winners = [];
			step = 'open';
			ctx.sound('question');
			ctx.round.open({ mute: 'everyone' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, close);
		}

		/** Alle sind fertig oder die Zeit ist um. Zu sehen ist noch nichts. */
		function close() {
			if (step !== 'open') return;
			stopClock();
			step = 'closed';
			ctx.round.close(findNearest());
		}

		function show(player: PlayerId) {
			if (step !== 'closed' || shown.has(player) || !guesses.has(player)) return;
			shown.add(player);
			ctx.sound('reveal');
		}

		function findNearest(): PlayerId[] {
			// Gerundet, damit 0,1 + 0,2 kein Kommastellen-Duell entscheidet.
			const off = (value: number) => Number(Math.abs(value - question!.answer).toFixed(6));
			const best = Math.min(...[...guesses.values()].map(off));
			return [...guesses].filter(([, value]) => off(value) === best).map(([id]) => id);
		}

		function solve() {
			if (step !== 'closed' || [...guesses.keys()].some((id) => !shown.has(id))) return;
			step = 'solution';
			nearest = findNearest();
			winners = [...new Set(nearest.map((id) => ctx.teams.of(id).id))];
			for (const team of winners) ctx.teams.addPoints(team, 1);
			ctx.sound(winners.length ? 'right' : 'reveal');

			const [a, b] = ctx.teams.all().map(({ id }) => ctx.teams.points(id));
			// Kommen beide gleichzeitig ans Ziel, geht es weiter.
			if (Math.max(a, b) >= settings.toWin && a !== b) ctx.finish();
		}

		const everyoneLocked = () => {
			const present = ctx.players.all().filter((p) => p.connected);
			return present.length > 0 && present.every((p) => locked.has(p.id));
		};

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT' && (step === 'waiting' || step === 'solution')) next();
				if (type === 'CLOSE') close();
				if (type === 'SHOW') show(payload as PlayerId);
				if (type === 'ANSWER') solve();
				if (!player || step !== 'open' || locked.has(player)) return;
				if (type === 'GUESS') {
					if (payload === null) guesses.delete(player);
					else guesses.set(player, Number((payload as number).toFixed(question!.decimals)));
				}
				if (type === 'LOCK' && guesses.has(player)) {
					locked.add(player);
					ctx.sound('lock');
					if (everyoneLocked()) close();
				}
			},
			onPresence() {
				if (step === 'open' && everyoneLocked()) close();
			},
			repeat: next,
			view: (viewer): View => ({
				question: question?.question ?? null,
				unit: question?.unit ?? '',
				decimals: question?.decimals ?? 0,
				number,
				step,
				locked: [...locked],
				mine: viewer.role === 'player' && step === 'open' ? (guesses.get(viewer.id) ?? null) : null,
				guesses: [...guesses]
					.filter(
						([player]) => shown.has(player) || (viewer.role === 'gamemaster' && step === 'closed'),
					)
					.map(([player, value]) => ({ player, value })),
				shown: [...shown],
				answer:
					question && (step === 'solution' || viewer.role === 'gamemaster')
						? question.answer
						: null,
				nearest,
				winners,
				toWin: settings.toWin,
				left: ctx.remaining('questions'),
			}),
			save: () => ({ number }),
			values: () => ({
				question: value(
					'Frage',
					orNone(
						object({
							question: ['Frage', text],
							answer: ['Lösung', num()],
							unit: ['Einheit', text],
							decimals: ['Nachkommastellen', int(0, 3)],
						}),
					),
					() => question ?? null,
					(next) => (question = next ?? undefined),
				),
				number: value(
					'Nummer der Frage',
					int(),
					() => number,
					(next) => (number = next),
				),
				step: value(
					'Abschnitt',
					choice({
						waiting: 'noch keine Frage',
						open: 'Schätzen',
						closed: 'Schätzungen zeigen',
						solution: 'Lösung sichtbar',
					}),
					() => step,
					(next) => (step = next),
				),
				guesses: playerValue('Schätzungen', num(-1e15, 1e15), guesses),
				locked: setValue('Festgelegt', player, locked),
				shown: setValue('Schätzung schon gezeigt', player, shown),
				nearest: value(
					'Am nächsten',
					list(player),
					() => nearest,
					(next) => (nearest = next),
				),
				winners: value(
					'Punkt für',
					list(team),
					() => winners,
					(next) => (winners = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
