import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, list, object, orNone, player, team, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { createNotes, noteMessages, type Notes } from '../../shared/notes';
import {
	createQuiz,
	quizFields,
	quizMessages,
	type QuizSaved,
	type QuizSettings,
	type QuizView,
} from '../../shared/quiz';
import { HINTS, parse, type Hint } from '../term';
import terms from './terms.json';

type Term = { term: string; category: string } & Record<`hint${(typeof HINTS)[number]}`, string>;
interface Settings extends QuizSettings {
	terms: Term[];
}
interface Known extends Hint {
	/** Welches Team den Hinweis bekommen hat. */
	owner: TeamId | null;
	/** Niemand wusste die Antwort, darum sehen ihn alle. */
	open: boolean;
}
/** `idle`: keine Frage offen. `asked`: Alle dürfen buzzern. `answered`: wird aufgelöst. */
export type Phase = 'idle' | 'asked' | 'answered';
export interface View extends QuizView {
	category: string | null;
	/** Spieler bekommen nur den Text der eigenen Hinweise. */
	hints: { label: string; text: string | null; owner: TeamId | null; open: boolean }[];
	/** Zu welchem Hinweis die Frage gehört. */
	at: number;
	phase: Phase;
	question: string | null;
	/** Wer auf die Frage geantwortet hat. `null`: Niemand wusste es. */
	by: PlayerId | null;
	/** Ob das stimmte. Bis der Gamemaster es zeigt, weiss es nur er. */
	correct: boolean | null;
	/** Das Ergebnis der Frage ist zu sehen. */
	told: boolean;
	/** Die Antwort auf die Frage ist zu sehen. */
	solved: boolean;
	answer: string | null;
	term: string | null;
	notes: Notes;
}

export const personal = ['hints', 'notes'];

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...quizFields(3),
		{
			key: 'terms',
			label: 'Begriffe',
			type: 'list',
			min: 1,
			help: 'Jeder Hinweis hat vier Teile: Thema | Hinweis | Quizfrage | Antwort. Von schwer nach leicht.',
			default: terms,
			fields: [
				{ key: 'term', label: 'Begriff', type: 'text' },
				{ key: 'category', label: 'Gesucht ist', type: 'text', placeholder: 'ein Land' },
				...HINTS.map((nr) => ({
					key: `hint${nr}`,
					label: `Hinweis ${nr}`,
					type: 'text' as const,
					placeholder: 'Währung | Dollar | Wie viele Saiten hat eine Geige? | 4',
				})),
			],
		},
	],
	check: ({ terms }) =>
		terms.flatMap((entry) =>
			HINTS.filter((nr) => !parse(entry[`hint${nr}`])).map(
				(nr) => `«${entry.term}», Hinweis ${nr}: Es braucht vier Teile, getrennt mit |.`,
			),
		),
	practice: {
		terms: [
			{
				term: 'Banane',
				category: 'eine Frucht',
				hint1: 'Botanisch | eine Beere | Wie viele Räder hat ein Dreirad? | 3',
				hint2: 'Meiste Ernte | in Indien | Welche Farbe hat der Himmel bei schönem Wetter? | Blau',
				hint3: 'Unreif | grün | Wie viele Monate hat ein Jahr? | 12',
				hint4: 'Kerne | fast keine | Welches Tier macht «Muh»? | Die Kuh',
				hint5: 'Form | krumm | Was ist zwei plus zwei? | 4',
				hint6: 'Schale | gelb | Wie heisst das Gegenteil von heiss? | Kalt',
			},
		],
	},
	messages: {
		...quizMessages,
		...noteMessages,
		/** Die Frage zum nächsten Hinweis. */
		ASK: { from: 'gamemaster', schema: z.undefined() },
		/** Der Buzz galt der Frage: War die Antwort richtig? */
		ANSWERED: { from: 'gamemaster', schema: z.boolean() },
		/** Niemand weiss die Antwort. */
		NOBODY: { from: 'gamemaster', schema: z.undefined() },
		/** Drei Schritte der Auflösung, die Reihenfolge ist frei. */
		TELL: { from: 'gamemaster', schema: z.undefined() },
		ANSWER: { from: 'gamemaster', schema: z.undefined() },
		HINT: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: QuizSaved) {
		const notes = createNotes(ctx, { stage: true });
		let term = '';
		let category = '';
		let hints: Known[] = [];
		let at = -1;
		let phase: Phase = 'idle';
		let by: PlayerId | null = null;
		let correct: boolean | null = null;
		let told = false;
		let solved = false;

		const quiz = createQuiz(
			ctx,
			settings,
			{
				// Ohne Frage gibt es noch nichts zu buzzern.
				holdBuzzer: true,
				begin() {
					const entry = ctx.draw<Term>('terms');
					if (!entry) return false;
					({ term, category } = entry);
					hints = HINTS.map((nr) => ({ ...parse(entry[`hint${nr}`])!, owner: null, open: false }));
					at = -1;
					settle();
					notes.clear();
					return true;
				},
				parts: () => ['Alle Hinweise', 'Begriff'],
				left: () => ctx.remaining('terms'),
			},
			saved,
		);

		const given = () => !!hints[at] && (hints[at].open || !!hints[at].owner);
		function settle() {
			phase = 'idle';
			by = null;
			correct = null;
			told = false;
			solved = false;
		}
		function ask() {
			settle();
			at += 1;
			phase = 'asked';
			ctx.sound('question');
			quiz.arm();
		}
		function answered(verdict: boolean, player: PlayerId) {
			quiz.release();
			by = player;
			correct = verdict;
			phase = 'answered';
		}
		function nobody() {
			ctx.buzzer.close();
			told = true;
			phase = 'answered';
		}
		/** Ist die Frage ganz aufgelöst, darf wieder jemand den Begriff lösen. */
		function step(sound: 'right' | 'wrong' | 'reveal' | 'flip') {
			ctx.sound(sound);
			if (!told || !solved || !given()) return;
			phase = 'idle';
			quiz.arm();
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'ANSWERED' && quiz.step === 'buzzed' && phase === 'asked') {
					return answered(payload as boolean, quiz.view(true).answering!);
				}
				if (quiz.onMessage(type, payload)) return;
				if (quiz.step !== 'open') return;
				if (notes.onMessage(type, payload, player)) return;
				if (type === 'ASK' && phase === 'idle' && at + 1 < hints.length) ask();
				if (type === 'NOBODY' && phase === 'asked') nobody();
				if (phase !== 'answered') return;
				if (type === 'TELL' && !told) {
					told = true;
					step(correct ? 'right' : 'wrong');
				} else if (type === 'ANSWER' && !solved) {
					solved = true;
					step('reveal');
				} else if (type === 'HINT' && !given()) {
					const own = by && ctx.teams.of(by).id;
					hints[at].owner = own && (correct ? own : ctx.teams.other(own).id);
					hints[at].open = !own;
					step('flip');
				}
			},
			repeat: quiz.repeat,
			view: (viewer): View => {
				const master = viewer.role === 'gamemaster';
				const running = quiz.step === 'open' || quiz.step === 'buzzed';
				const all = viewer.role !== 'player' || quiz.has(0);
				return {
					...quiz.view(master),
					category: category || null,
					hints: hints.map(({ label, text, owner, open }) => {
						const seen = open || !!owner;
						const reads = master || quiz.has(0) || (seen && (all || open || owner === viewer.team));
						return { label, text: reads ? text : null, owner, open };
					}),
					at: running ? at : -1,
					phase: running ? phase : 'idle',
					question: running && at >= 0 ? hints[at].question : null,
					by,
					correct: master || told ? correct : null,
					told,
					solved,
					answer: running && at >= 0 && (master || solved) ? hints[at].answer : null,
					term: term && (master || quiz.has(1)) ? term : null,
					notes: notes.view(viewer),
				};
			},
			save: quiz.save,
			values: () => ({
				...quiz.values(),
				term: value(
					'Gesuchter Begriff',
					text,
					() => term,
					(next) => (term = next),
				),
				category: value(
					'Gesucht ist',
					text,
					() => category,
					(next) => (category = next),
				),
				hints: value(
					'Hinweise',
					list(
						object({
							label: ['Thema', text],
							text: ['Hinweis', text],
							question: ['Frage', text],
							answer: ['Antwort', text],
							owner: ['Gehört', orNone(team)],
							open: ['Sehen alle', bool],
						}),
					),
					() => hints,
					(next) => (hints = next),
				),
				at: value(
					'Aktueller Hinweis',
					int(-1, HINTS.length - 1),
					() => at,
					(next) => (at = Math.min(next, hints.length - 1)),
					'Gezählt ab 0',
				),
				phase: value(
					'Stand der Frage',
					choice({
						idle: 'keine Frage offen',
						asked: 'Frage ist gestellt',
						answered: 'wird aufgelöst',
					}),
					() => phase,
					(next) => (phase = next),
				),
				by: value(
					'Hat die Frage beantwortet',
					orNone(player),
					() => by,
					(next) => (by = next),
				),
				correct: value(
					'Antwort auf die Frage war richtig',
					orNone(bool),
					() => correct,
					(next) => (correct = next),
				),
				told: value(
					'Ergebnis der Frage ist gezeigt',
					bool,
					() => told,
					(next) => (told = next),
				),
				solved: value(
					'Antwort der Frage ist gezeigt',
					bool,
					() => solved,
					(next) => (solved = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
