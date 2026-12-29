import { randomInt } from 'node:crypto';
import type { ServerGame } from 'gameshow-sdk';
import { bool, int, list, object, orNone, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import {
	createQuiz,
	every,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import statements from './statements.json';

interface Round {
	statement: string;
	/** Wahre Antworten, mit Strichpunkt getrennt. */
	truths: string;
	lie: string;
	why: string;
}
interface Settings extends QuizSettings {
	stepSeconds: number;
	rounds: Round[];
}
export interface View extends QuizView {
	statement: string | null;
	/** Bisher gezeigte Antworten, die letzte steht gross da. */
	answers: string[];
	/** Die Antworten laufen, der Buzzer ist frei. */
	started: boolean;
	/** Welche Antwort gelogen ist. Vor der Auflösung nur beim Gamemaster. */
	lie: number | null;
	why: string | null;
	/** Alle Antworten in ihrer Reihenfolge, nur für den Gamemaster. */
	plan: string[];
}

const LIE = 0;
const WHY = 1;
const split = (truths: string) =>
	truths
		.split(';')
		.map((truth) => truth.trim())
		.filter(Boolean);

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(7, [
			{
				key: 'stepSeconds',
				label: 'Zeit pro Antwort',
				type: 'number',
				unit: 's',
				default: 2,
				min: 0.5,
				max: 20,
				step: 0.5,
			},
		]).filter(({ key }) => key !== 'answerSeconds'),
		{
			key: 'rounds',
			label: 'Aussagen',
			type: 'list',
			min: 1,
			help: 'Aussagen mit «kein» oder «nicht» sind viel schwerer. Wann die Lüge kommt, ist Zufall.',
			default: statements,
			fields: [
				{
					key: 'statement',
					label: 'Aussage',
					type: 'text',
					placeholder: 'Ich bin eine Stadt am Meer',
				},
				{
					key: 'truths',
					label: 'Wahre Antworten, mit Strichpunkt getrennt',
					type: 'text',
					placeholder: 'Neapel; Barcelona; Marseille',
				},
				{ key: 'lie', label: 'Lüge', type: 'text', placeholder: 'Madrid' },
				{ key: 'why', label: 'Erklärung', type: 'text', optional: true },
			],
		},
	],
	check: ({ rounds }) =>
		rounds.flatMap(({ statement, truths }, at) =>
			split(truths).length < 2
				? `Aussage ${at + 1}, «${statement}»: Es braucht mindestens zwei wahre Antworten.`
				: [],
		),
	practice: {
		rounds: [
			{
				statement: 'Ich bin ein Säugetier',
				truths: 'Hund; Wal; Fledermaus; Igel',
				lie: 'Pinguin',
				why: 'Pinguine sind Vögel. Sie haben Federn und legen Eier.',
			},
		],
	},
	messages: {
		...quizMessages,
		/** Die Aussage ist vorgelesen, die Antworten beginnen. */
		START: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		let round: Round | undefined;
		let plan: string[] = [];
		let lie = 0;
		let count = 0;
		let started = false;
		let stop = () => {};

		const quiz = createQuiz(
			ctx,
			settings,
			{
				holdBuzzer: true,
				begin() {
					round = ctx.draw<Round>('rounds');
					if (!round) return false;
					plan = split(round.truths);
					for (let at = plan.length - 1; at > 0; at--) {
						const other = randomInt(at + 1);
						[plan[at], plan[other]] = [plan[other], plan[at]];
					}
					// Nie gleich als Erste, sonst rät niemand mit.
					lie = randomInt(1, plan.length + 1);
					plan.splice(lie, 0, round.lie);
					count = 0;
					started = false;
					return true;
				},
				halt: () => stop(),
				buzz: () => count > lie,
				parts: () => ['Lüge', ...(round?.why ? ['Erklärung'] : [])],
				show(part) {
					// Vielleicht war sie noch gar nicht an der Reihe.
					if (part === LIE) count = Math.max(count, lie + 1);
				},
				left: () => ctx.remaining('rounds'),
			},
			saved,
		);

		function step() {
			count += 1;
			ctx.sound('flip');
			ctx.buzzer.revealed();
			return count < plan.length;
		}

		return {
			onMessage(type, payload) {
				if (quiz.onMessage(type, payload)) return;
				if (type === 'START' && quiz.step === 'open' && !started) {
					started = true;
					quiz.arm();
					if (step()) stop = every(ctx, settings.stepSeconds * 1000, step);
				}
			},
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				return {
					...quiz.view(master),
					statement: round?.statement ?? null,
					answers: plan.slice(0, count),
					started,
					lie: round && (master || quiz.has(LIE)) ? lie : null,
					why: round && (master || quiz.has(WHY)) ? round.why : null,
					plan: master ? plan : [],
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				round: value(
					'Aussage',
					orNone(
						object({
							statement: ['Aussage', text],
							truths: ['Wahre Antworten', text],
							lie: ['Lüge', text],
							why: ['Erklärung', text],
						}),
					),
					() => round ?? null,
					(next) => (round = next ?? undefined),
				),
				plan: value(
					'Antworten in ihrer Reihenfolge',
					list(text),
					() => plan,
					(next) => (plan = next),
				),
				lie: value(
					'Platz der Lüge',
					int(0, 99),
					() => lie,
					(next) => (lie = next),
					'Gezählt ab 0',
				),
				count: value(
					'Gezeigte Antworten',
					int(0, 99),
					() => count,
					(next) => (count = Math.min(next, plan.length)),
				),
				started: value(
					'Antworten laufen',
					bool,
					() => started,
					(next) => (started = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
