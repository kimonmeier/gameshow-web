import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, list, object, orNone, player, team, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { award } from '../../shared/award';
import {
	compare,
	DECK,
	findSets,
	isSet,
	sameCard,
	TRAITS,
	type Card,
	type Match,
	type Trait,
} from '../cards';

interface Settings {
	toWin: number;
	wrongGivesPoint: boolean;
}
interface Saved {
	number: number;
	board: Card[];
	/** Plätze, deren Karten schon gewertet sind und noch ersetzt werden müssen. */
	done: number[];
}
export type Step = 'waiting' | 'deal' | 'open' | 'buzzed' | 'check' | 'solved';
export interface View {
	number: number;
	step: Step;
	/** Zwölf Plätze. `null`, solange dort noch keine Karte liegt. */
	cards: (Card | null)[];
	picked: number[];
	/** Karten eines Sets, die der Gamemaster als Tipp verraten hat. */
	hints: number[];
	/** Das Urteil zu den Eigenschaften, eine nach der anderen. */
	matches: Match[];
	answering: PlayerId | null;
	right: boolean | null;
	winner: TeamId | null;
	toWin: number;
	/** Alle Sets auf dem Feld, nur beim Gamemaster. */
	sets: number[][] | null;
}

const SLOTS = 12;
const DEAL_MS = 110;
/** So lange sind die alten Karten weg, bevor die neuen kommen. */
const CLEAR_MS = 450;
/** Pause zwischen zwei Eigenschaften beim Auflösen. */
const MATCH_MS = 650;

const slots = Array.from({ length: SLOTS }, (_, at) => at);

/** Neue Karten für diese Plätze. Danach steckt immer mindestens ein Set im Feld. */
export function refill(board: Card[], places: number[]): Card[] {
	for (;;) {
		const deck = DECK.filter((card) => !board.some((other) => other && sameCard(card, other)));
		const next = [...board];
		for (const at of places) [next[at]] = deck.splice(randomInt(deck.length), 1);
		if (findSets(next).length) return next;
	}
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 6, min: 1, max: 20 },
		{
			key: 'wrongGivesPoint',
			label: 'Bei einem falschen Set punktet die Gegenseite',
			type: 'boolean',
			default: true,
		},
	],
	practice: { toWin: 2 },
	messages: {
		/** Teilt aus oder lässt nach einem falschen Set weitersuchen. */
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		/** Wählt eine genannte Karte aus oder wieder ab. */
		PICK: {
			from: 'gamemaster',
			schema: z
				.number()
				.int()
				.min(0)
				.max(SLOTS - 1),
		},
		CHECK: { from: 'gamemaster', schema: z.undefined() },
		NO_ANSWER: { from: 'gamemaster', schema: z.undefined() },
		HINT: { from: 'gamemaster', schema: z.undefined() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		let number = saved?.number ?? 0;
		let board = saved ? refill(saved.board, saved.done) : refill([], slots);
		/** Plätze, auf denen noch keine Karte liegt. */
		let empty = [...slots];
		let picked: number[] = [];
		let hints: number[] = [];
		let matches: Match[] = [];
		let answering: PlayerId | null = null;
		let step: Step = 'waiting';
		let right: boolean | null = null;
		let winner: TeamId | null = null;
		let stop = () => {};

		function clear() {
			picked = [];
			matches = [];
			answering = null;
			right = null;
			winner = null;
		}

		/** Legt die Karten einzeln hin. Erst wenn alle liegen, ist der Buzzer frei. */
		function deal(places: number[], delay: number) {
			stop();
			clear();
			hints = [];
			empty = places;
			number += 1;
			step = 'deal';
			ctx.sound('question');
			stop = ctx.clock.after(delay, lay);
		}
		function lay() {
			empty = empty.slice(1);
			ctx.sound('place');
			if (empty.length) stop = ctx.clock.after(DEAL_MS, lay);
			else search();
		}

		function search() {
			clear();
			step = 'open';
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.revealed();
			ctx.buzzer.open((player) => {
				answering = player;
				step = 'buzzed';
			});
		}

		/** Die Karten eines gefundenen Sets, sie werden vor der nächsten Runde ersetzt. */
		const done = () => (step === 'solved' && right !== false ? picked : []);

		function next() {
			if (step === 'waiting') return deal([...slots], 0);
			// Nach einem falschen Set liegen dieselben Karten da, das richtige fehlt ja noch.
			if (right === false) return search();
			const places = done();
			board = refill(board, places);
			deal(places, CLEAR_MS);
		}

		function pick(at: number) {
			if (picked.includes(at)) picked = picked.filter((other) => other !== at);
			else if (picked.length < 3) {
				picked = [...picked, at];
				ctx.sound('lock');
			}
		}

		/** Zeigt eine Eigenschaft nach der anderen, danach kommen Ton und Punkt. */
		function check() {
			step = 'check';
			const all = compare(picked.map((at) => board[at]));
			const show = () => {
				if (matches.length === all.length) return solve(isSet(picked.map((at) => board[at])));
				matches = all.slice(0, matches.length + 1);
				ctx.sound('reveal');
				stop = ctx.clock.after(MATCH_MS, show);
			};
			stop = ctx.clock.after(MATCH_MS / 2, show);
		}

		function solve(verdict: boolean) {
			step = 'solved';
			right = verdict;
			ctx.round.close(verdict && answering ? [answering] : []);
			if (answering) winner = award(ctx, answering, verdict, settings);
		}

		/** Niemand findet etwas: Der Gamemaster zeigt ein Set, Punkte gibt es keine. */
		function skip() {
			ctx.buzzer.close();
			ctx.round.close();
			[picked] = findSets(board);
			matches = compare(picked.map((at) => board[at]));
			step = 'solved';
			ctx.sound('reveal');
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				if (type === 'PICK' && step === 'buzzed') pick(payload as number);
				if (type === 'CHECK' && step === 'buzzed' && picked.length === 3) check();
				if (type === 'NO_ANSWER' && step === 'buzzed') {
					picked = [];
					solve(false);
				}
				// Zwei Karten verraten ist genug, die dritte ergibt sich daraus.
				if (type === 'HINT' && step === 'open' && hints.length < 2) {
					hints = findSets(board)[0].slice(0, hints.length + 1);
					ctx.sound('flip');
				}
				if (type === 'SKIP' && step === 'open') skip();
			},
			repeat() {
				board = refill([], slots);
				deal([...slots], CLEAR_MS);
			},
			view: ({ role }): View => ({
				number,
				step,
				cards: board.map((card, at) => (empty.includes(at) ? null : card)),
				picked,
				hints,
				matches,
				answering,
				right,
				winner,
				toWin: settings.toWin,
				sets: role === 'gamemaster' ? findSets(board) : null,
			}),
			save: (): Saved => ({ number, board, done: done() }),
			values: () => {
				const places = slots.map((at) => `Karte ${at + 1}`);
				const marks = (label: string, get: () => number[], set: (at: number[]) => void, max = 12) =>
					value(
						label,
						list(bool, places),
						() => slots.map((at) => get().includes(at)),
						(next) => {
							const chosen = slots.filter((at) => next[at]);
							if (chosen.length > max) throw new Error(`Es sind höchstens ${max} Karten möglich.`);
							set(chosen);
						},
					);
				return {
					board: value(
						'Karten',
						list(
							object(
								Object.fromEntries(
									TRAITS.map(({ key, label, options }) => [
										key,
										[label, choice(Object.fromEntries(options.map((name, at) => [at, name])))],
									]),
								),
							),
							places,
						),
						() =>
							board.map((card) =>
								Object.fromEntries(TRAITS.map(({ key }) => [key, String(card[key])])),
							),
						(next) => {
							const cards = next.map(
								(card) =>
									Object.fromEntries(TRAITS.map(({ key }) => [key, Number(card[key])])) as Card,
							);
							if (
								cards.some((card, at) => cards.findIndex((other) => sameCard(card, other)) < at)
							) {
								throw new Error('Jede Karte gibt es nur einmal.');
							}
							if (!findSets(cards).length) throw new Error('In diesen Karten steckt kein Set.');
							board = cards;
							hints = [];
						},
						'Im Feld muss immer mindestens ein Set stecken.',
					),
					picked: marks(
						'Genannte Karten',
						() => picked,
						(at) => (picked = at),
						3,
					),
					hints: marks(
						'Verratene Karten',
						() => hints,
						(at) => (hints = at),
						2,
					),
					number: value(
						'Nummer der Runde',
						int(),
						() => number,
						(next) => (number = next),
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
							waiting: 'noch keine Karten',
							deal: 'die Karten werden gelegt',
							open: 'es wird gesucht',
							buzzed: 'jemand antwortet',
							check: 'es wird aufgelöst',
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
				};
			},
		};
	},
} satisfies ServerGame<Settings>;
