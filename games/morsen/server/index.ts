import type { ServerGame } from 'gameshow-sdk';
import { bool, int, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import {
	createQuiz,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import { encode } from '../morse';
import words from './words.json';

interface Settings extends QuizSettings {
	unitMs: number;
	pitch: number;
	words: { word: string }[];
}
export interface View extends QuizView {
	/** Was gerade piept. Eine neue Nummer heisst: nochmals von vorne. */
	signal: { id: number; codes: string[] } | null;
	unitMs: number;
	pitch: number;
	/** Die Zeichen pro Buchstabe, sobald sie aufgelöst sind. */
	codes: string[] | null;
	word: string | null;
}

const SIGNS = 0;
const WORD = 1;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(5, [
			{
				key: 'unitMs',
				label: 'Länge eines Punkts',
				type: 'number',
				unit: 'ms',
				default: 180,
				min: 50,
				max: 600,
				step: 10,
			},
			{
				key: 'pitch',
				label: 'Tonhöhe',
				type: 'number',
				unit: 'Hz',
				default: 620,
				min: 200,
				max: 1500,
				step: 10,
			},
		]),
		{
			key: 'words',
			label: 'Wörter',
			type: 'list',
			min: 1,
			help: 'Nur Buchstaben von A bis Z, ohne Umlaute. Kurze Wörter sind schwer genug.',
			default: words,
			fields: [{ key: 'word', label: 'Wort', type: 'text', placeholder: 'ANKER' }],
		},
	],
	check: ({ words }) =>
		words.flatMap(({ word }) =>
			/^[a-z]{1,12}$/i.test(word) ? [] : [`«${word}»: nur Buchstaben von A bis Z, höchstens zwölf.`],
		),
	practice: { words: [{ word: 'SOS' }] },
	messages: {
		...quizMessages,
		REPLAY: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		let word = '';
		let played = 0;
		let playing = false;

		const quiz = createQuiz(
			ctx,
			settings,
			{
				begin() {
					const entry = ctx.draw<{ word: string }>('words');
					if (!entry) return false;
					word = entry.word.toUpperCase();
					play();
					return true;
				},
				halt: () => (playing = false),
				parts: () => ['Morsezeichen', 'Wort'],
				left: () => ctx.remaining('words'),
			},
			saved,
		);
		function play() {
			played += 1;
			playing = true;
		}

		return {
			onMessage(type, payload) {
				if (quiz.onMessage(type, payload)) return;
				if (type === 'REPLAY' && word && (quiz.step === 'open' || quiz.has(SIGNS))) play();
			},
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				return {
					...quiz.view(master),
					signal: playing ? { id: played, codes: encode(word) } : null,
					unitMs: settings.unitMs,
					pitch: settings.pitch,
					codes: word && (master || quiz.has(SIGNS)) ? encode(word) : null,
					word: word && (master || quiz.has(WORD)) ? word : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				word: value(
					'Gesuchtes Wort',
					text,
					() => word,
					(next: string) => {
						if (!/^[a-z]*$/i.test(next)) throw new Error('Nur Buchstaben von A bis Z.');
						word = next.toUpperCase();
					},
				),
				played: value(
					'So oft abgespielt',
					int(),
					() => played,
					(next) => (played = next),
				),
				playing: value(
					'Der Ton läuft',
					bool,
					() => playing,
					(next) => (playing = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
