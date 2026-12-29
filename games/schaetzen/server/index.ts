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
export interface View {
	question: string | null;
	unit: string;
	decimals: number;
	number: number;
	step: 'waiting' | 'open' | 'guesses' | 'solution';
	/** Wer abgegeben hat, nie was. */
	locked: PlayerId[];
	mine: number | null;
	guesses: { player: PlayerId; value: number }[] | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	answer: number | null;
	nearest: PlayerId[];
	winners: TeamId[];
	toWin: number;
	left: number;
}

/** Zuerst alle Schätzungen, dann erst die Lösung. */
const SUSPENSE_MS = 3_500;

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
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		REVEAL: { from: 'gamemaster', schema: z.undefined() },
		/** Entwurf. Läuft die Zeit ab, zählt der letzte. */
		GUESS: { from: 'player', schema: z.number().min(-1e15).max(1e15).nullable() },
		LOCK: { from: 'player', schema: z.undefined() },
	},

	create(ctx, settings, saved?: { number: number }) {
		const guesses = new Map<PlayerId, number>();
		const locked = new Set<PlayerId>();
		let question: Question | undefined;
		let number = saved?.number ?? 0;
		let step: View['step'] = 'waiting';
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
			nearest = [];
			winners = [];
			step = 'open';
			ctx.round.open({ mute: 'everyone' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, showGuesses);
		}

		function showGuesses() {
			if (step !== 'open') return;
			stopClock();
			step = 'guesses';
			ctx.round.close(findNearest());
			ctx.sound('reveal');
			ctx.clock.after(SUSPENSE_MS, solve);
		}

		function findNearest(): PlayerId[] {
			// Gerundet, damit 0,1 + 0,2 kein Kommastellen-Duell entscheidet.
			const off = (value: number) => Number(Math.abs(value - question!.answer).toFixed(6));
			const best = Math.min(...[...guesses.values()].map(off));
			return [...guesses].filter(([, value]) => off(value) === best).map(([id]) => id);
		}

		function solve() {
			step = 'solution';
			nearest = findNearest();
			winners = [...new Set(nearest.map((id) => ctx.teams.of(id).id))];
			for (const team of winners) ctx.teams.addPoints(team, 1);
			if (winners.length) ctx.sound('right');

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
				if (type === 'REVEAL') showGuesses();
				if (!player || step !== 'open' || locked.has(player)) return;
				if (type === 'GUESS') {
					if (payload === null) guesses.delete(player);
					else guesses.set(player, Number((payload as number).toFixed(question!.decimals)));
				}
				if (type === 'LOCK' && guesses.has(player)) {
					locked.add(player);
					if (everyoneLocked()) showGuesses();
				}
			},
			onPresence() {
				if (step === 'open' && everyoneLocked()) showGuesses();
			},
			repeat: next,
			view: (viewer): View => ({
				question: question?.question ?? null,
				unit: question?.unit ?? '',
				decimals: question?.decimals ?? 0,
				number,
				step,
				locked: [...locked],
				mine: viewer.role === 'player' ? (guesses.get(viewer.id) ?? null) : null,
				guesses:
					step === 'open' || step === 'waiting'
						? null
						: [...guesses].map(([player, value]) => ({ player, value })),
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
						guesses: 'Schätzungen zeigen',
						solution: 'Lösung zeigen',
					}),
					() => step,
					(next) => (step = next),
				),
				guesses: playerValue('Schätzungen', num(-1e15, 1e15), guesses),
				locked: setValue('Festgelegt', player, locked),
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
