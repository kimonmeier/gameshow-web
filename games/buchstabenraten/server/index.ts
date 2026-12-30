import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, list, object, orNone, player, team, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { award } from '../../shared/award';
import words from './words.json';

interface Word {
	hint: string;
	word: string;
}
interface Settings {
	words: Word[];
	toWin: number;
	stepSeconds: number;
	wrongGivesPoint: boolean;
}
export type Step = 'waiting' | 'open' | 'buzzed' | 'rush' | 'solved';
export interface View {
	hint: string | null;
	step: Step;
	/** Nur die aufgedeckten Buchstaben, ohne Lücken. */
	text: string;
	/** Zu jedem Zeichen in `text`, als wievieltes es erschienen ist. */
	order: number[];
	answering: PlayerId | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	word: string | null;
	/** Das Urteil des Gamemasters, bis zur Auflösung kennt nur er es. */
	right: boolean | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

/** Nach dem Urteil laufen die restlichen Buchstaben in diesem Tempo durch. */
const RUSH_MS = 130;
/** Das volle Wort steht kurz da, bevor Ton und Punkt kommen. */
const PAUSE_MS = 700;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'stepSeconds',
			label: 'Neuer Buchstabe alle',
			type: 'number',
			unit: 's',
			default: 2.5,
			min: 0.5,
			max: 10,
			step: 0.5,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 5, min: 1, max: 20 },
		{
			key: 'wrongGivesPoint',
			label: 'Bei «Falsch» punktet die Gegenseite',
			type: 'boolean',
			default: true,
		},
		{
			key: 'words',
			label: 'Wörter',
			type: 'list',
			min: 1,
			default: words,
			fields: [
				{
					key: 'hint',
					label: 'Hinweis',
					type: 'text',
					placeholder: 'Ich bin eine Grossstadt in Deutschland',
				},
				{ key: 'word', label: 'Wort', type: 'text', placeholder: 'Chemnitz' },
			],
		},
	],
	practice: { words: [{ hint: 'Ich bin ein Obst', word: 'Banane' }] },
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings) {
		const shown = new Set<number>();
		let entry: Word | undefined;
		let letters: string[] = [];
		let answering: PlayerId | null = null;
		let winner: TeamId | null = null;
		let step: Step = 'waiting';
		let right: boolean | null = null;
		let stop = () => {};

		function use(next: Word | undefined) {
			entry = next;
			// Gross bleibt gross. Nur ein Leerzeichen würde etwas über die Länge verraten.
			letters = [...(entry?.word ?? '').replace(/\s/g, '')];
			for (const at of [...shown]) if (at >= letters.length) shown.delete(at);
		}

		/** Tippt einen zufälligen Buchstaben. `false`, wenn alle da sind. */
		function type(): boolean {
			const hidden = letters.map((_, i) => i).filter((i) => !shown.has(i));
			if (hidden.length === 0) return false;
			shown.add(hidden[randomInt(hidden.length)]);
			ctx.sound('letter');
			return true;
		}

		/** Steht das ganze Wort da, wartet es auf einen Buzz oder den Gamemaster. */
		function proceed() {
			if (!type()) return;
			ctx.buzzer.revealed();
			stop = ctx.clock.after(settings.stepSeconds * 1000, proceed);
		}

		function next() {
			const drawn = ctx.draw<Word>('words');
			if (!drawn) return ctx.finish();
			shown.clear();
			use(drawn);
			answering = null;
			right = null;
			winner = null;
			step = 'open';
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.open((player) => {
				// Die Buchstaben halten an, solange geantwortet wird.
				stop();
				answering = player;
				step = 'buzzed';
			});
			stop = ctx.clock.after(settings.stepSeconds * 1000, proceed);
		}

		/** Der Rest erscheint schnell, erst danach ist klar, ob es gestimmt hat. */
		function judge(verdict: boolean | null) {
			stop();
			right = verdict;
			step = 'rush';
			ctx.round.close(verdict && answering ? [answering] : []);
			rush();
		}
		function rush() {
			if (type()) stop = ctx.clock.after(RUSH_MS, rush);
			else stop = ctx.clock.after(PAUSE_MS, solve);
		}
		function solve() {
			step = 'solved';
			ctx.buzzer.close();
			if (answering && right !== null) winner = award(ctx, answering, right, settings);
			else ctx.sound('reveal');
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				if (type === 'SKIP' && step === 'open') judge(null);
				if (type === 'JUDGE' && step === 'buzzed') judge(payload as boolean);
			},
			repeat: next,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const solved = step === 'solved';
				const order = [...shown];
				const visible = letters.flatMap((_, at) => (shown.has(at) ? [at] : []));
				return {
					hint: entry?.hint ?? null,
					step,
					// Position und Wortlänge bleiben geheim.
					text: visible.map((at) => letters[at]).join(''),
					order: visible.map((at) => order.indexOf(at)),
					answering,
					word: entry && (solved || master) ? entry.word : null,
					right: solved || master ? right : null,
					winner,
					toWin: settings.toWin,
					left: ctx.remaining('words'),
				};
			},
			values: () => ({
				entry: value(
					'Gesuchtes Wort',
					orNone(object({ hint: ['Hinweis', text], word: ['Wort', text] })),
					() => entry ?? null,
					(next) => use(next ?? undefined),
				),
				shown: value(
					'Aufgedeckte Buchstaben',
					list(bool, letters),
					() => letters.map((_, at) => shown.has(at)),
					(next) => {
						shown.clear();
						next.forEach((on, at) => on && at < letters.length && shown.add(at));
					},
				),
				answering: value(
					'Antwortet gerade',
					orNone(player),
					() => answering,
					(next) => (answering = next),
				),
				step: value(
					'Abschnitt',
					choice({
						waiting: 'noch kein Wort',
						open: 'es wird geraten',
						buzzed: 'jemand antwortet',
						rush: 'die Buchstaben laufen durch',
						solved: 'aufgelöst',
					}),
					() => step,
					(next: Step) => (step = next),
				),
				right: value(
					'Antwort war richtig',
					orNone(bool),
					() => right,
					(next) => (right = next),
				),
				winner: value(
					'Punkt für',
					orNone(team),
					() => winner,
					(next) => (winner = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
