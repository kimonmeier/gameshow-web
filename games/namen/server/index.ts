import type { ServerGame } from 'gameshow-sdk';
import { int, list, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import {
	createQuiz,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import names from './names.json';
import practice from './practice.json';

const PLACES = [1, 2, 3, 4, 5] as const;
type Place = (typeof PLACES)[number];
type Entry = { name: string } & Record<`person${Place}` | `image${Place}`, string>;
interface Settings extends QuizSettings {
	stepSeconds: number;
	names: Entry[];
}
export interface View extends QuizView {
	/** Noch verdeckte Bilder und Namen sind `null`. */
	people: { url: string | null; name: string | null }[];
	/** So viele Bilder sind schon erschienen. */
	count: number;
	/** Der gesuchte Vorname. */
	name: string | null;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(6, [
			{
				key: 'stepSeconds',
				label: 'Zeit pro Bild',
				type: 'number',
				unit: 's',
				default: 6,
				min: 1,
				max: 60,
			},
		]),
		{
			key: 'names',
			label: 'Vornamen',
			type: 'list',
			min: 1,
			help: 'Fünf Personen mit demselben Vornamen, von schwer nach leicht. Bei Künstlern zählt der Künstlername.',
			default: names,
			fields: [
				{ key: 'name', label: 'Vorname', type: 'text' },
				...PLACES.flatMap((nr) => [
					{ key: `person${nr}`, label: `Person ${nr}, ganzer Name`, type: 'text' as const },
					{ key: `image${nr}`, label: `Bild ${nr}`, type: 'image' as const, ratio: 0.8 },
				]),
			],
		},
	],
	practice: { names: practice },
	messages: {
		...quizMessages,
		/** Das nächste Bild kommt früher. */
		PICTURE: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		let name = '';
		let people: string[] = [];
		let urls: string[] = [];
		let count = 0;
		let stop = () => {};

		const quiz = createQuiz(
			ctx,
			settings,
			{
				begin() {
					const entry = ctx.draw<Entry>('names');
					if (!entry) return false;
					name = entry.name;
					people = PLACES.map((nr) => entry[`person${nr}`]);
					urls = PLACES.map((nr) => ctx.secretAsset(entry[`image${nr}`]));
					count = 1;
					wait();
					return true;
				},
				halt: () => stop(),
				// Zu jeder Person gehört auch ihr Bild, falls es noch nicht zu sehen war.
				parts: () => ['Vornamen', ...people],
				left: () => ctx.remaining('names'),
			},
			saved,
		);
		function wait() {
			if (count < PLACES.length) stop = ctx.clock.after(settings.stepSeconds * 1000, picture);
		}
		function picture() {
			stop();
			count += 1;
			ctx.sound('flip');
			ctx.buzzer.revealed();
			wait();
		}

		return {
			onMessage(type, payload) {
				if (quiz.onMessage(type, payload)) return;
				if (type === 'PICTURE' && quiz.step === 'open' && count < PLACES.length) picture();
			},
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				return {
					...quiz.view(master),
					people: people.map((person, at) => ({
						url: at < count || quiz.has(at + 1) ? urls[at] : null,
						name: master || quiz.has(at + 1) ? person : null,
					})),
					count,
					name: name && (master || quiz.has(0)) ? name : null,
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				name: value(
					'Gesuchter Vorname',
					text,
					() => name,
					(next) => (name = next),
				),
				people: value(
					'Personen',
					list(text),
					() => people,
					(next: string[]) => {
						if (next.length !== people.length) throw new Error('Es bleiben gleich viele Personen.');
						people = next;
					},
				),
				count: value(
					'Gezeigte Bilder',
					int(0, PLACES.length),
					() => count,
					(next) => (count = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
