import { randomInt } from 'node:crypto';
import type { ServerGame } from 'gameshow-sdk';
import { num, text, value } from 'gameshow-sdk/values';
import {
	createQuiz,
	every,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import { cut, flip, lengthOf, type Line } from '../outline';

interface Country {
	code: string;
	name: string;
	continent: string;
	width: number;
	height: number;
	rings: Line[];
}
interface Settings extends QuizSettings {
	seconds: number;
	continent: string;
	/** Nur in der Testrunde: Es kommen genau diese Länder. */
	only?: string[];
}
export interface View extends QuizView {
	width: number;
	height: number;
	/** Was schon gezeichnet ist, auf dem Kopf. */
	lines: Line[];
	complete: boolean;
	/** Der Gamemaster hat das Land richtig herum gedreht. */
	turned: boolean;
	name: string | null;
}
interface Saved extends QuizSaved {
	asked: string[];
}
type Part = 'outline' | 'turn' | 'name';
const LABELS: Record<Part, string> = {
	outline: 'Ganzen Umriss',
	turn: 'Richtig herum',
	name: 'Namen',
};

const TICK_MS = 250;
/** Dieses Land kommt nur in der Testrunde. */
const EXAMPLE = 'ch';

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(5, [
			{
				key: 'seconds',
				label: 'Zeit, bis der Umriss fertig ist',
				type: 'number',
				unit: 's',
				default: 30,
				min: 5,
				max: 180,
			},
		]),
		{
			key: 'continent',
			label: 'Länder aus',
			type: 'select',
			default: 'all',
			options: [
				{ value: 'all', label: 'der ganzen Welt' },
				{ value: 'EU', label: 'Europa' },
				{ value: 'AF', label: 'Afrika' },
				{ value: 'AS', label: 'Asien' },
				{ value: 'AM', label: 'Amerika' },
				{ value: 'OC', label: 'Ozeanien' },
			],
		},
	],
	practice: { only: [EXAMPLE] },
	messages: quizMessages,

	create(ctx, settings, saved?: Saved) {
		const countries: Country[] = JSON.parse(ctx.secretText('umrisse.json'));
		const asked = new Set(saved?.asked);
		let country: Country | undefined;
		let lines: Line[] = [];
		let length = 0;
		/** Anteil des Umrisses, der schon gezeichnet ist. */
		let drawn = 0;
		let kinds: Part[] = [];
		let stop = () => {};

		const fresh = () =>
			countries.filter(({ code, continent }) => {
				if (asked.has(code)) return false;
				if (settings.only) return settings.only.includes(code);
				return code !== EXAMPLE && ['all', continent].includes(settings.continent);
			});
		function use(next: Country) {
			country = next;
			lines = flip(next.rings, next.width, next.height);
			length = lines.reduce((sum, line) => sum + lengthOf(line), 0);
		}
		const shows = (part: Part) => kinds.includes(part) && quiz.has(kinds.indexOf(part));

		const quiz = createQuiz(
			ctx,
			settings,
			{
				begin() {
					const pool = fresh();
					if (!pool.length) return false;
					use(pool[randomInt(pool.length)]);
					asked.add(country!.code);
					drawn = 0;
					kinds = [];
					stop = every(ctx, TICK_MS, () => {
						drawn = Math.min(drawn + TICK_MS / (settings.seconds * 1000), 1);
						return drawn < 1;
					});
					return true;
				},
				halt() {
					stop();
					kinds = drawn < 1 ? ['outline', 'turn', 'name'] : ['turn', 'name'];
				},
				parts: () => kinds.map((kind) => LABELS[kind]),
				left: () => fresh().length,
			},
			saved,
		);

		return {
			onMessage: (type, payload) => void quiz.onMessage(type, payload),
			repeat: quiz.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const complete = !!country && (shows('outline') || drawn >= 1);
				return {
					...quiz.view(master),
					width: country?.width ?? 1000,
					height: country?.height ?? 1000,
					lines: complete ? lines : cut(lines, length * drawn),
					complete,
					turned: shows('turn'),
					name: country && (master || shows('name')) ? country.name : null,
				};
			},
			save: (): Saved => ({ ...quiz.save(), asked: [...asked] }),
			values: () => ({
				...quiz.values(),
				country: value(
					'Gesuchtes Land',
					text,
					() => country?.name ?? '',
					(name: string) => {
						if (!name) return;
						const next = countries.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
						if (!next) throw new Error(`Von «${name}» gibt es keinen Umriss.`);
						use(next);
					},
				),
				drawn: value(
					'Gezeichneter Anteil',
					num(0, 1),
					() => drawn,
					(next) => (drawn = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
