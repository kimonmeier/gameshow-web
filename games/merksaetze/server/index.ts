import type { ServerGame } from 'gameshow-sdk';
import { int, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import {
	createQuiz,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import texts from './texts.json';

interface Settings extends QuizSettings {
	texts: { text: string }[];
}
export interface View extends QuizView {
	/** Verdeckte Wörter sind `null`. */
	words: (string | null)[];
	/** So viele Wörter stimmten bisher. */
	said: number;
	/** Das erste falsche Wort, sobald das Ergebnis gezeigt ist. */
	mistake: number | null;
}

/** Punkte für einen fehlerfreien Text. */
export const REWARD = 2;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(6).map((field) =>
			field.key === 'answerSeconds' && field.type === 'number'
				? { ...field, label: 'Zeit zum Aufsagen', default: 45 }
				: field,
		),
		{
			key: 'texts',
			label: 'Texte',
			type: 'list',
			min: 1,
			default: texts,
			fields: [{ key: 'text', label: 'Text', type: 'text', long: true }],
		},
	],
	practice: {
		texts: [
			{
				text: 'Sechs Enten watscheln langsam über die Brücke und suchen das beste Brot der Stadt.',
			},
		],
	},
	messages: {
		...quizMessages,
		/** So viele Wörter vom Anfang an waren richtig. */
		SAID: { from: 'gamemaster', schema: z.number().int().min(0).max(500) },
	},

	create(ctx, settings, saved?: QuizSaved) {
		let words: string[] = [];
		let said = 0;

		const quiz = createQuiz(
			ctx,
			settings,
			{
				points: { right: REWARD, wrong: 1 },
				begin() {
					const entry = ctx.draw<{ text: string }>('texts');
					if (!entry) return false;
					words = entry.text.split(/\s+/).filter(Boolean);
					said = 0;
					return true;
				},
				parts: () => ['Ganzen Text'],
				left: () => ctx.remaining('texts'),
			},
			saved,
		);

		return {
			onMessage(type, payload) {
				if (quiz.onMessage(type, payload)) return;
				const { step, result } = quiz.view(true);
				if (type !== 'SAID' || result || (step !== 'buzzed' && step !== 'judged')) return;
				said = Math.min(payload as number, words.length);
				ctx.sound('letter');
			},
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const { right, result } = quiz.view(true);
				const all = master || quiz.step === 'open' || quiz.has(0);
				return {
					...quiz.view(master),
					words: words.map((word, at) => (all || at < said ? word : null)),
					said,
					mistake: result && right === false && said < words.length ? said : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				text: value(
					'Text',
					text,
					() => words.join(' '),
					(next: string) => (words = next.split(/\s+/).filter(Boolean)),
				),
				said: value(
					'Richtige Wörter',
					int(0, 500),
					() => said,
					(next) => (said = Math.min(next, words.length)),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
