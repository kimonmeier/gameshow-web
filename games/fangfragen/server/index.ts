import type { ServerGame } from 'gameshow-sdk';
import { int, list, object, text, value } from 'gameshow-sdk/values';
import {
	createQuiz,
	every,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import { parse, problems, words, type Segment } from '../story';
import stories from './stories.json';

interface Story {
	title: string;
	text: string;
}
interface Settings extends QuizSettings {
	speed: number;
	stories: Story[];
}
export interface View extends QuizView {
	title: string | null;
	/** So weit ist schon vorgelesen. */
	lead: string;
	question: string;
	/** Die Frage ist fertig vorgelesen. */
	complete: boolean;
	answer: string | null;
	trap: string | null;
	/** Der ganze Text zum Vorlesen, nur für den Gamemaster. */
	script: { lead: string; question: string } | null;
	/** Fragen, die in dieser Geschichte noch kommen. */
	rest: number;
}
interface Saved extends QuizSaved {
	title: string;
	segments: Segment[];
	at: number;
}
type Part = 'question' | 'answer' | 'trap';
const LABELS: Record<Part, string> = { question: 'Ganze Frage', answer: 'Lösung', trap: 'Falle' };

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(7, [
			{
				key: 'speed',
				label: 'Tempo beim Mitlesen, Wörter pro Sekunde',
				type: 'number',
				default: 2.5,
				min: 0.5,
				max: 8,
				step: 0.1,
			},
		]),
		{
			key: 'stories',
			label: 'Geschichten',
			type: 'list',
			min: 1,
			help: 'Fragen stehen im Text in geschweiften Klammern: {Frage | Lösung | Falle}. Die Falle darf fehlen.',
			default: stories,
			fields: [
				{ key: 'title', label: 'Titel', type: 'text' },
				{ key: 'text', label: 'Text mit Fragen', type: 'text', long: true },
			],
		},
	],
	check: ({ stories }) =>
		stories.flatMap(({ title, text }) => problems(text).map((problem) => `«${title}»: ${problem}`)),
	practice: {
		stories: [
			{
				title: 'Am See',
				text: 'Es ist ein warmer Sommertag am See. Die Sonne scheint, und ein Eis tropft auf den Steg. {Die Sonne ist ein Stern, aber was ist der Mond? | Ein Trabant, also ein Begleiter der Erde | Wer zu früh buzzert, sagt Stern.}',
			},
		],
	},
	messages: quizMessages,

	create(ctx, settings, saved?: Saved) {
		let title = saved?.title ?? '';
		let segments: Segment[] = saved?.segments ?? [];
		let at = saved?.at ?? -1;
		/** So viele Wörter von Erzählung und Frage sind gelesen. */
		let read = 0;
		let kinds: Part[] = [];
		let stop = () => {};

		const now = (): Segment | undefined => segments[at];
		const split = () => {
			const lead = words(now()?.lead ?? '');
			const question = words(now()?.question ?? '');
			return { lead, question, total: lead.length + question.length };
		};
		/** Was es noch zu zeigen gibt, hängt davon ab, wie weit gelesen wurde. */
		const settle = () => {
			kinds = [
				...(read < split().total ? (['question'] as const) : []),
				'answer',
				...(now()?.trap ? (['trap'] as const) : []),
			];
		};
		const shows = (part: Part) => kinds.includes(part) && quiz.has(kinds.indexOf(part));

		const quiz = createQuiz(
			ctx,
			settings,
			{
				holdBuzzer: true,
				begin() {
					if (at + 1 >= segments.length) {
						const story = ctx.draw<Story>('stories');
						if (!story) return false;
						title = story.title;
						segments = parse(story.text);
						at = -1;
					}
					at += 1;
					read = 0;
					kinds = [];
					const { lead, total } = split();
					// Ohne Erzählung davor beginnt gleich die Frage.
					const step = () => {
						read += 1;
						if (read === lead.length + 1) quiz.arm();
						return read < total;
					};
					stop = every(ctx, 1000 / settings.speed, step);
					return true;
				},
				halt() {
					stop();
					settle();
				},
				parts: () => kinds.map((kind) => LABELS[kind]),
				left: () => segments.length - 1 - at || ctx.remaining('stories'),
			},
			saved,
		);

		return {
			onMessage: (type, payload) => void quiz.onMessage(type, payload),
			repeat() {
				at = Math.max(at - 1, -1);
				quiz.repeat();
			},
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const { lead, question, total } = split();
				const whole = shows('question') || read >= total;
				return {
					...quiz.view(master),
					title: title || null,
					lead: lead.slice(0, read).join(' '),
					question: (whole
						? question
						: question.slice(0, Math.max(read - lead.length, 0))
					).join(' '),
					complete: total > 0 && whole,
					answer: now() && (master || shows('answer')) ? now()!.answer : null,
					trap: now() && (master || shows('trap')) ? now()!.trap : null,
					script: master && now() ? { lead: now()!.lead, question: now()!.question } : null,
					rest: Math.max(segments.length - 1 - at, 0),
				};
			},
			save: (): Saved => {
				const { number } = quiz.save();
				const done = quiz.step === 'waiting' || quiz.step === 'solved';
				return { number, title, segments, at: done ? at : at - 1 };
			},
			values: () => ({
				...quiz.values(),
				title: value(
					'Geschichte',
					text,
					() => title,
					(next) => (title = next),
				),
				segments: value(
					'Fragen dieser Geschichte',
					list(
						object({
							lead: ['Erzählung davor', text],
							question: ['Frage', text],
							answer: ['Lösung', text],
							trap: ['Falle', text],
						}),
					),
					() => segments,
					(next) => (segments = next),
				),
				at: value(
					'Aktuelle Frage',
					int(-1, 99),
					() => at,
					(next) => (at = Math.min(next, segments.length - 1)),
					'Gezählt ab 0',
				),
				read: value(
					'Gelesene Wörter',
					int(0, 999),
					() => read,
					(next) => (read = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
