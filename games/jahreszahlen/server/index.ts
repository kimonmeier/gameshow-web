import type { ServerGame } from 'gameshow-sdk';
import { int, object, orNone, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import {
	createQuiz,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import years from './years.json';

type HintKey = `hint${1 | 2 | 3 | 4 | 5}`;
type Entry = { year: number } & Record<HintKey, string>;
interface Settings extends QuizSettings {
	stepSeconds: number;
	years: Entry[];
}
export interface View extends QuizView {
	/** Noch verdeckte Hinweise sind `null`. */
	hints: (string | null)[];
	/** So viele Hinweise kamen vor dem Buzz. Der Rest erscheint in der Auflösung. */
	count: number;
	year: number | null;
}

const KEYS: HintKey[] = ['hint1', 'hint2', 'hint3', 'hint4', 'hint5'];
const LEVELS = ['sehr schwer', 'schwer', 'mittel', 'leicht', 'sehr leicht'];

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(5, [
			{
				key: 'stepSeconds',
				label: 'Zeit pro Hinweis',
				type: 'number',
				unit: 's',
				default: 10,
				min: 2,
				max: 120,
			},
		]),
		{
			key: 'years',
			label: 'Jahre',
			type: 'list',
			min: 1,
			help: 'Fünf Ereignisse aus demselben Jahr, von schwer nach leicht.',
			default: years,
			fields: [
				{ key: 'year', label: 'Jahr', type: 'number', min: -5000, max: 2100 },
				...KEYS.map((key, at) => ({ key, label: `Hinweis ${at + 1}, ${LEVELS[at]}`, type: 'text' as const })),
			],
		},
	],
	practice: {
		years: [
			{
				year: 2002,
				hint1: 'Winterspiele in Salt Lake City',
				hint2: 'Die Schweiz tritt der UNO bei',
				hint3: 'Hochwasser an der Elbe',
				hint4: 'Brasilien wird in Yokohama Fussballweltmeister',
				hint5: 'Wir bezahlen zum ersten Mal mit Euro-Scheinen',
			},
		],
	},
	messages: {
		...quizMessages,
		/** Der nächste Hinweis kommt früher. */
		HINT: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		let entry: Entry | undefined;
		let count = 0;
		let stop = () => {};

		/** Fehlen noch Hinweise, gehören sie zur Auflösung. */
		const parts = () => [...(count < KEYS.length ? ['Restliche Hinweise'] : []), 'Jahr'];
		const quiz = createQuiz(
			ctx,
			settings,
			{
				begin() {
					entry = ctx.draw<Entry>('years');
					if (!entry) return false;
					count = 1;
					wait();
					return true;
				},
				halt: () => stop(),
				resume: wait,
				parts,
				left: () => ctx.remaining('years'),
			},
			saved,
		);
		const shows = (part: string) => {
			const at = parts().indexOf(part);
			return at >= 0 && quiz.has(at);
		};

		function wait() {
			if (count < KEYS.length) stop = ctx.clock.countdown(settings.stepSeconds * 1000, hint);
		}
		function hint() {
			stop();
			count += 1;
			ctx.sound('reveal');
			ctx.buzzer.revealed();
			wait();
		}

		return {
			onMessage(type, payload) {
				if (quiz.onMessage(type, payload)) return;
				if (type === 'HINT' && quiz.step === 'open' && count < KEYS.length) hint();
			},
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const all = master || shows('Restliche Hinweise');
				return {
					...quiz.view(master),
					hints: KEYS.map((key, at) => (entry && (all || at < count) ? entry[key] : null)),
					count,
					year: entry && (master || shows('Jahr')) ? entry.year : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				entry: value(
					'Gesuchtes Jahr',
					orNone(
						object({
							year: ['Jahr', int(-5000, 2100)],
							...Object.fromEntries(
								KEYS.map((key, at): [string, [string, typeof text]] => [
									key,
									[`Hinweis ${at + 1}`, text],
								]),
							),
						}),
					),
					() => entry ?? null,
					(next) => (entry = next ?? undefined),
				),
				count: value(
					'Gezeigte Hinweise',
					int(0, KEYS.length),
					() => count,
					(next) => (count = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
