import type { ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, orNone, setValue, team, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { MAX_WORDS, stakes } from '../stakes';
import questions from './questions.json';

interface Question {
	question: string;
	answer: string;
}
interface Settings {
	rounds: number;
	redactSeconds: number;
	answerSeconds: number;
	questions: Question[];
}
interface Saved {
	number: number;
}
/** `redact`: Es wird geschwärzt. `ready`: fertig. `ask`: Die Gegenseite rät. `judged`: Antwort gewertet. */
type Step = 'waiting' | 'redact' | 'ready' | 'ask' | 'judged' | 'solved';

/** Ein Wort mit seinem Satzzeichen. Geschwärzt ist `text` leer. */
export interface Word {
	text: string | null;
	tail: string;
}
export interface View {
	number: number;
	rounds: number;
	left: number;
	step: Step;
	redactors: TeamId | null;
	/** Die Frage, wie alle sie sehen. Leer, solange geschwärzt wird. */
	words: Word[];
	/** Wörter, die geschwärzt waren und wieder zu sehen sind. */
	uncovered: number[];
	/** So viele Wörter sind geschwärzt. */
	count: number | null;
	late: boolean;
	answer: string | null;
	/** Nur für die Schwärzer und den Gamemaster. */
	secret: { words: string[]; marked: number[]; answer: string } | null;
	/** Nur der Gamemaster kennt sie vor dem Ergebnis. */
	verdict: boolean | null;
	result: boolean;
	winner: TeamId | null;
	gain: number;
	drums: number;
}

/** Was die Schwärzer wissen, sieht sonst niemand. */
export const personal = ['secret'];

export const split = (question: string) =>
	question
		.split(/\s+/)
		.filter(Boolean)
		.map((word) => {
			const [, text, tail] = word.match(/^(.*?)([.,;:!?»"]*)$/)!;
			return { text, tail };
		});

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'rounds', label: 'Runden', type: 'number', default: 8, min: 1, max: 20 },
		{
			key: 'redactSeconds',
			label: 'Zeit zum Schwärzen',
			type: 'number',
			unit: 's',
			default: 60,
			min: 5,
			max: 300,
		},
		{
			key: 'answerSeconds',
			label: 'Zeit zum Antworten',
			type: 'number',
			unit: 's',
			default: 30,
			min: 5,
			max: 300,
		},
		{
			key: 'questions',
			label: 'Fragen',
			type: 'list',
			min: 1,
			default: questions,
			fields: [
				{ key: 'question', label: 'Frage', type: 'text' },
				{ key: 'answer', label: 'Antwort', type: 'text' },
			],
		},
	],
	check: ({ questions }) =>
		questions.flatMap(({ question }) => {
			const { length } = split(question);
			return length < 4 || length > 16 ? [`«${question}» braucht 4 bis 16 Wörter.`] : [];
		}),
	practice: {
		rounds: 1,
		questions: [{ question: 'Welches Tier bellt und wedelt mit dem Schwanz?', answer: 'Hund' }],
	},
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		/** Ein Klick schwärzt, ein zweiter nimmt es zurück. */
		MARK: { from: 'player', schema: z.number().int().min(0).max(50) },
		DONE: { from: 'player', schema: z.undefined() },
		/** Der Gamemaster schwärzt selbst oder korrigiert. */
		CHANGE: { from: 'gamemaster', schema: z.number().int().min(0).max(50) },
		CLOSE: { from: 'gamemaster', schema: z.undefined() },
		/** Zeigt die geschwärzte Frage und startet die Uhr. */
		ASK: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		DRUM: { from: 'gamemaster', schema: z.undefined() },
		UNCOVER: { from: 'gamemaster', schema: z.number().int().min(0).max(50) },
		ANSWER: { from: 'gamemaster', schema: z.undefined() },
		RESULT: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		const marked = new Set<number>();
		const uncovered = new Set<number>();
		let entry: Question = { question: '', answer: '' };
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let late = false;
		let answered = false;
		let verdict: boolean | null = null;
		let result = false;
		let winner: TeamId | null = null;
		let gain = 0;
		let drums = 0;
		let stop = () => {};

		const words = () => split(entry.question);
		const redactors = () => ctx.teams.all()[Math.max(number - 1, 0) % 2].id;
		const left = () => Math.min(settings.rounds - number, ctx.remaining('questions'));

		function next() {
			stop();
			if (number >= settings.rounds) return ctx.finish();
			const drawn = ctx.draw<Question>('questions');
			if (!drawn) return ctx.finish();
			entry = drawn;
			number += 1;
			step = 'redact';
			marked.clear();
			uncovered.clear();
			late = false;
			answered = false;
			verdict = null;
			result = false;
			winner = null;
			gain = 0;
			ctx.sound('question');
			// Die Gegenseite hört nicht, was geschwärzt wird.
			ctx.round.open({ mute: 'opponents' });
			stop = ctx.clock.countdown(settings.redactSeconds * 1000, close);
		}
		function mark(at: number) {
			if (at >= words().length) return;
			if (marked.delete(at) || marked.size >= MAX_WORDS) return;
			marked.add(at);
		}
		function close() {
			stop();
			step = 'ready';
			ctx.sound('lock');
		}
		function ask() {
			step = 'ask';
			ctx.sound('reveal');
			ctx.round.open();
			stop = ctx.clock.countdown(settings.answerSeconds * 1000, () => (late = true));
		}
		function judge(right: boolean) {
			stop();
			if (step === 'ask') {
				ctx.sound('lock');
				ctx.round.close(right ? ctx.teams.other(redactors()).members : []);
			}
			step = 'judged';
			verdict = right;
		}
		function reveal() {
			const { right, wrong } = stakes(marked.size);
			result = true;
			step = 'solved';
			winner = verdict ? ctx.teams.other(redactors()).id : redactors();
			gain = verdict ? right : wrong;
			ctx.sound(verdict ? 'right' : 'wrong');
			ctx.teams.addPoints(winner, gain);
		}

		return {
			onMessage(type, payload, player) {
				const after = step === 'judged' || step === 'solved';
				const mine = player !== null && ctx.teams.of(player).id === redactors();
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				else if (type === 'MARK' && step === 'redact' && mine) mark(payload as number);
				else if (type === 'DONE' && step === 'redact' && mine && marked.size) close();
				else if (type === 'CHANGE' && (step === 'redact' || step === 'ready'))
					mark(payload as number);
				else if (type === 'CLOSE' && step === 'redact') close();
				else if (type === 'ASK' && step === 'ready' && marked.size) ask();
				else if (type === 'JUDGE' && (step === 'ask' || step === 'judged'))
					judge(payload as boolean);
				else if (type === 'DRUM' && step === 'judged') {
					drums += 1;
					ctx.sound('suspense');
				} else if (type === 'RESULT' && step === 'judged') reveal();
				else if (type === 'ANSWER' && after && !answered) {
					answered = true;
					ctx.sound('reveal');
				} else if (type === 'UNCOVER' && after) {
					const at = payload as number;
					if (!marked.has(at) || uncovered.has(at)) return;
					uncovered.add(at);
					ctx.sound('flip');
				}
			},
			repeat() {
				number = Math.max(number - 1, 0);
				next();
			},
			view(viewer): View {
				const master = viewer.role === 'gamemaster';
				const asked = step === 'ask' || step === 'judged' || step === 'solved';
				const knows =
					step !== 'waiting' &&
					(master || (viewer.role === 'player' && viewer.team === redactors()));
				return {
					number,
					rounds: settings.rounds,
					left: left(),
					step,
					redactors: step === 'waiting' ? null : redactors(),
					words: asked
						? words().map(({ text, tail }, at) => ({
								text: marked.has(at) && !uncovered.has(at) ? null : text,
								tail,
							}))
						: [],
					uncovered: [...uncovered],
					count: asked ? marked.size : null,
					late,
					answer: answered ? entry.answer : null,
					secret: knows
						? {
								words: words().map(({ text, tail }) => text + tail),
								marked: [...marked],
								answer: entry.answer,
							}
						: null,
					verdict: master || result ? verdict : null,
					result,
					winner,
					gain,
					drums,
				};
			},
			save: (): Saved => ({
				number: step === 'waiting' || step === 'solved' ? number : number - 1,
			}),
			values: () => ({
				number: value(
					'Nummer der Runde',
					int(),
					() => number,
					(next) => (number = next),
				),
				step: value(
					'Abschnitt',
					choice({
						waiting: 'noch keine Frage',
						redact: 'es wird geschwärzt',
						ready: 'fertig geschwärzt',
						ask: 'Frage ist zu sehen',
						judged: 'Antwort ist gewertet',
						solved: 'aufgelöst',
					}),
					() => step,
					(next) => (step = next),
				),
				question: value(
					'Frage',
					text,
					() => entry.question,
					(question) => (entry = { ...entry, question }),
				),
				answer: value(
					'Antwort',
					text,
					() => entry.answer,
					(answer) => (entry = { ...entry, answer }),
				),
				marked: setValue('Geschwärzte Wörter', int(0, 50), marked, 'Gezählt ab 0'),
				uncovered: setValue('Wieder aufgedeckt', int(0, 50), uncovered, 'Gezählt ab 0'),
				answered: value(
					'Antwort ist gezeigt',
					bool,
					() => answered,
					(next) => (answered = next),
				),
				late: value(
					'Zeit ist um',
					bool,
					() => late,
					(next) => (late = next),
				),
				verdict: value(
					'Antwort war richtig',
					orNone(bool),
					() => verdict,
					(next) => (verdict = next),
				),
				result: value(
					'Ergebnis ist gezeigt',
					bool,
					() => result,
					(next) => (result = next),
				),
				winner: value(
					'Punkte für',
					orNone(team),
					() => winner,
					(next) => (winner = next),
				),
				gain: value(
					'So viele Punkte',
					int(0, MAX_WORDS),
					() => gain,
					(next) => (gain = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
