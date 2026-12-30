import type { ServerGame, TeamId } from 'gameshow-sdk';
import { teamLabel } from 'gameshow-sdk/label';
import { choice, int, object, orNone, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { createNotes, noteMessages, type Notes } from '../../shared/notes';
import {
	createQuiz,
	every,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import questions from './questions.json';

interface Question {
	question: string;
	year: number;
}
interface Settings extends QuizSettings {
	tipSeconds: number;
	stepSeconds: number;
	maxTolerance: number;
	questions: Question[];
}
/** `tip`: Die Teams tippen. `ready`: Tipps stehen fest. `grow`: Die Toleranz wächst. */
export type Phase = 'tip' | 'ready' | 'grow';
export interface View extends QuizView {
	question: string | null;
	phase: Phase;
	tolerance: number;
	max: number;
	/** Wer schon ein Jahr eingetippt hat, nie welches. */
	given: TeamId[];
	/** Gezeigte Tipps. Der Gamemaster sieht alle. */
	tips: { team: TeamId; year: number }[];
	/** Eingabe des eigenen Teams, solange getippt wird. */
	mine: string;
	notes: Notes;
	year: number | null;
}

export const personal = ['notes'];

const YEAR = /^-?\d{1,4}$/;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		// Beim Buzz steht der Tipp schon fest, zum Antworten braucht es keine Zeit.
		...quizFields(5, [
			{
				key: 'tipSeconds',
				label: 'Zeit zum Tippen',
				type: 'number',
				unit: 's',
				default: 30,
				min: 5,
				max: 180,
			},
			{
				key: 'stepSeconds',
				label: 'Zeit, bis die Toleranz wächst',
				type: 'number',
				unit: 's',
				default: 2,
				min: 0.5,
				max: 30,
				step: 0.5,
			},
			{
				key: 'maxTolerance',
				label: 'Grösste Toleranz in Jahren',
				type: 'number',
				default: 5,
				min: 1,
				max: 10,
			},
		]).filter(({ key }) => key !== 'answerSeconds'),
		{
			key: 'questions',
			label: 'Fragen',
			type: 'list',
			min: 1,
			default: questions,
			fields: [
				{ key: 'question', label: 'Frage', type: 'text' },
				{ key: 'year', label: 'Jahr', type: 'number', min: -5000, max: 2100 },
			],
		},
	],
	practice: { questions: [{ question: 'Wann kam der Film «Titanic» ins Kino?', year: 1997 }] },
	messages: {
		...quizMessages,
		...noteMessages,
		/** Entwurf. Ist die Zeit um, zählt der letzte. */
		TIP: { from: 'player', schema: z.string().regex(/^-?\d{0,4}$/) },
		/** Die Toleranz beginnt zu wachsen. */
		START: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		const notes = createNotes(ctx);
		const tips = new Map<TeamId, string>();
		let question: Question | undefined;
		let phase: Phase = 'tip';
		let tolerance = 0;
		let stop = () => {};

		const tipOf = (team: TeamId) => {
			const tip = tips.get(team) ?? '';
			return YEAR.test(tip) ? Number(tip) : null;
		};
		const labels = () =>
			ctx.teams.all().map((team) => `Tipp ${teamLabel(team, ctx.players.all())}`);

		const quiz = createQuiz(
			ctx,
			{ ...settings, answerSeconds: 1 },
			{
				holdBuzzer: true,
				begin() {
					question = ctx.draw<Question>('questions');
					if (!question) return false;
					tips.clear();
					notes.clear();
					phase = 'tip';
					tolerance = 0;
					stop = ctx.clock.countdown(settings.tipSeconds * 1000, () => {
						phase = 'ready';
						ctx.sound('lock');
					});
					return true;
				},
				halt: () => stop(),
				buzz(player) {
					const tip = tipOf(ctx.teams.of(player).id);
					return tip !== null && Math.abs(tip - question!.year) <= tolerance;
				},
				parts: () => [...labels(), 'Lösung'],
				left: () => ctx.remaining('questions'),
			},
			saved,
		);

		function grow() {
			stop();
			phase = 'grow';
			ctx.sound('question');
			quiz.arm();
			stop = every(ctx, settings.stepSeconds * 1000, () => {
				// Auch die letzte Stufe steht einen ganzen Schritt lang.
				if (tolerance >= settings.maxTolerance) {
					quiz.close();
					return false;
				}
				tolerance += 1;
				ctx.sound('letter');
				ctx.buzzer.revealed();
			});
		}

		return {
			onMessage(type, payload, player) {
				if (quiz.onMessage(type, payload)) return;
				if (quiz.step !== 'open') return;
				if (type === 'START' && phase !== 'grow') grow();
				if (type === 'TIP' && player && phase === 'tip') {
					tips.set(ctx.teams.of(player).id, payload as string);
				}
				notes.onMessage(type, payload, player);
			},
			repeat: quiz.repeat,
			view: (viewer): View => {
				const master = viewer.role === 'gamemaster';
				const teams = ctx.teams.all();
				return {
					...quiz.view(master),
					question: question?.question ?? null,
					phase,
					tolerance,
					max: settings.maxTolerance,
					given: teams.filter(({ id }) => tipOf(id) !== null).map(({ id }) => id),
					tips: teams.flatMap(({ id }, at) => {
						const year = tipOf(id);
						return year !== null && (master || quiz.has(at)) ? [{ team: id, year }] : [];
					}),
					mine:
						viewer.role === 'player' && quiz.step === 'open' ? (tips.get(viewer.team) ?? '') : '',
					notes: notes.view(viewer),
					year: question && (master || quiz.has(teams.length)) ? question.year : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				question: value(
					'Frage',
					orNone(object({ question: ['Frage', text], year: ['Jahr', int(-5000, 2100)] })),
					() => question ?? null,
					(next) => (question = next ?? undefined),
				),
				phase: value(
					'Phase beim Raten',
					choice({
						tip: 'es wird getippt',
						ready: 'Tipps stehen fest',
						grow: 'Toleranz wächst',
					}),
					() => phase,
					(next) => (phase = next),
				),
				tolerance: value(
					'Toleranz in Jahren',
					int(0, 10),
					() => tolerance,
					(next) => (tolerance = next),
				),
				tips: value(
					'Tipps',
					object(
						Object.fromEntries(
							ctx.teams
								.all()
								.map((team): [string, [string, ReturnType<typeof orNone>]] => [
									team.id,
									[teamLabel(team, ctx.players.all()), orNone(int(-5000, 2100))],
								]),
						),
					),
					() => Object.fromEntries(ctx.teams.all().map(({ id }) => [id, tipOf(id)])),
					(next: Record<TeamId, number | null>) => {
						for (const { id } of ctx.teams.all()) {
							if (next[id] === null) tips.delete(id);
							else tips.set(id, String(next[id]));
						}
					},
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
