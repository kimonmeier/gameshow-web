import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { z } from 'zod';
import events from './events.json';

interface Event {
	title: string;
	year: number;
}
interface Settings {
	events: Event[];
	seconds: number;
	startCards: number;
	toWin: number;
}
export interface View {
	row: Event[];
	/** Karte, die gelegt wird. Das Jahr fehlt bis zum Ablegen. */
	card: { title: string; year: number | null } | null;
	/** Lücke, über der die Person gerade schwebt. */
	hover: number | null;
	placed: { gap: number; correct: boolean; by: PlayerId | null } | null;
	open: boolean;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'seconds',
			label: 'Zeit pro Karte',
			type: 'number',
			unit: 's',
			default: 20,
			min: 5,
			max: 180,
		},
		{
			key: 'startCards',
			label: 'Karten am Anfang einer Reihe',
			type: 'number',
			default: 2,
			min: 1,
			max: 5,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 3, min: 1, max: 20 },
		{
			key: 'events',
			label: 'Ereignisse',
			help: 'Mit eigenen Themen wird es persönlich, etwa «Unser Freundeskreis».',
			type: 'list',
			min: 3,
			default: events,
			fields: [
				{ key: 'title', label: 'Ereignis', type: 'text' },
				{ key: 'year', label: 'Jahr', type: 'number', min: -5000, max: 2100 },
			],
		},
	],
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		HOVER: { from: 'control', schema: z.number().int().min(0).max(60).nullable() },
		PLACE: { from: 'control', schema: z.number().int().min(0).max(60) },
	},

	create(ctx, { seconds, startCards, toWin }, saved?: { row: Event[]; team: TeamId | null }) {
		let row: Event[] = saved?.row ?? [];
		let card: Event | null = null;
		let hover: number | null = null;
		let placed: View['placed'] = null;
		let open = false;
		let winner: TeamId | null = null;
		let stopClock = () => {};

		ctx.turn.give(saved?.team ?? undefined);

		const add = (event: Event) => {
			row = [...row, event].sort((a, b) => a.year - b.year);
		};
		const teamOnTurn = () => {
			const player = ctx.turn.current();
			return player ? ctx.teams.of(player).id : ctx.teams.all()[0].id;
		};

		/** Räumt den letzten Zug ab und gibt weiter. */
		function settle() {
			if (!placed) return;
			if (placed.correct) add(card!);
			else row = [];
			ctx.turn.next();
			placed = null;
			card = null;
		}

		function next() {
			settle();
			while (row.length < startCards) {
				const event = ctx.draw<Event>('events');
				if (!event) return ctx.finish();
				add(event);
			}
			const drawn = ctx.draw<Event>('events');
			if (!drawn) return ctx.finish();
			card = drawn;
			hover = null;
			winner = null;
			open = true;
			ctx.round.open({ mute: 'opponents' });
			stopClock = ctx.clock.countdown(seconds * 1000, () => place(null));
		}

		/** `null`: Die Zeit ist um, das zählt als Fehler. */
		function place(gap: number | null) {
			if (!open || !card) return;
			open = false;
			stopClock();
			const player = ctx.turn.current();
			const correct =
				gap !== null &&
				gap <= row.length &&
				(gap === 0 || row[gap - 1].year <= card.year) &&
				(gap === row.length || card.year <= row[gap].year);

			placed = { gap: gap ?? hover ?? row.length, correct, by: player };
			hover = null;
			ctx.round.close(correct && player ? [player] : []);
			ctx.sound(correct ? 'right' : 'wrong');
			if (correct) return;

			winner = ctx.teams.other(teamOnTurn()).id;
			ctx.teams.addPoints(winner, 1);
			if (ctx.teams.points(winner) >= toWin) ctx.finish(winner);
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && !open) next();
				if (type === 'HOVER' && open) hover = payload as number | null;
				if (type === 'PLACE') place(payload as number);
			},
			repeat() {
				// Dieselbe Person bekommt eine andere Karte, die Reihe bleibt.
				open = false;
				placed = null;
				card = null;
				next();
			},
			view: (viewer): View => ({
				row,
				card: card && {
					title: card.title,
					year: open && viewer.role !== 'gamemaster' ? null : card.year,
				},
				hover,
				placed,
				open,
				winner,
				toWin,
				left: ctx.remaining('events'),
			}),
			save: () => {
				const team = teamOnTurn();
				return placed
					? {
							row: placed.correct ? [...row, card!].sort((a, b) => a.year - b.year) : [],
							team: ctx.teams.other(team).id,
						}
					: { row, team };
			},
		};
	},
} satisfies ServerGame<Settings>;
