import type { ServerGame } from 'gameshow-sdk';
import { int, object, orNone, text, value } from 'gameshow-sdk/values';
import {
	createQuiz,
	every,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import { LAST, LEVELS, RATIO } from '../levels';
import images from './images.json';
import practice from './practice.json';

interface Entry {
	question: string;
	answer: string;
	/** Eine Datei pro Stufe, von grob nach scharf. */
	image: string[];
}
interface Settings extends QuizSettings {
	seconds: number;
	images: Entry[];
}
export interface View extends QuizView {
	question: string | null;
	/** Nur die Stufe, die gerade zu sehen ist. */
	url: string | null;
	level: number;
	/** So lange dauert eine Stufe. */
	stepMs: number;
	sharp: boolean;
	answer: string | null;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(5, [
			{
				key: 'seconds',
				label: 'Zeit, bis das Bild erkennbar ist',
				type: 'number',
				unit: 's',
				default: 30,
				min: 5,
				max: 180,
			},
		]),
		{
			key: 'images',
			label: 'Bilder',
			type: 'list',
			min: 1,
			help: 'Zu jedem Bild eine eigene Frage, etwa «Wer ist das?» oder «Welcher Ort ist das?».',
			default: images,
			fields: [
				{ key: 'image', label: 'Bild', type: 'image', levels: LEVELS, ratio: RATIO },
				{ key: 'question', label: 'Frage', type: 'text', default: 'Was ist das?' },
				{ key: 'answer', label: 'Lösung', type: 'text' },
			],
		},
	],
	practice: { images: practice },
	messages: quizMessages,

	create(ctx, settings, saved?: QuizSaved) {
		let entry: Entry | undefined;
		let level = 0;
		let url: string | null = null;
		let stop = () => {};
		const stepMs = Math.round((settings.seconds * 1000) / LAST);

		/** Jede Stufe hat eine neue Adresse, die nächste kennt niemand im Voraus. */
		function focus(next: number) {
			level = next;
			url = entry ? ctx.secretAsset(entry.image[level]) : null;
		}
		const quiz = createQuiz(
			ctx,
			settings,
			{
				begin() {
					entry = ctx.draw<Entry>('images');
					if (!entry) return false;
					focus(0);
					stop = every(ctx, stepMs, () => {
						focus(level + 1);
						return level < LAST;
					});
					return true;
				},
				halt: () => stop(),
				parts: () => ['Scharfes Bild', 'Antwort'],
				show(part) {
					if (part === 0) focus(LEVELS.length - 1);
				},
				left: () => ctx.remaining('images'),
			},
			saved,
		);

		return {
			onMessage: (type, payload) => void quiz.onMessage(type, payload),
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				return {
					...quiz.view(master),
					question: entry?.question ?? null,
					url,
					level,
					stepMs,
					sharp: level === LEVELS.length - 1,
					answer: entry && (master || quiz.has(1)) ? entry.answer : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				entry: value(
					'Bild',
					orNone(object({ question: ['Frage', text], answer: ['Lösung', text] })),
					() => (entry ? { question: entry.question, answer: entry.answer } : null),
					(next: Omit<Entry, 'image'> | null) => {
						if (entry && next) entry = { ...entry, ...next };
					},
				),
				level: value(
					'Schärfe',
					int(0, LEVELS.length - 1),
					() => level,
					(next) => focus(next),
					'0 ist am gröbsten',
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
