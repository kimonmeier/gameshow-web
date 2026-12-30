import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, int, list, object, orNone, player, team, text, value } from 'gameshow-sdk/values';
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
	/** Karte, die gelegt wird. Das Jahr fehlt, bis der Gamemaster aufdeckt. */
	card: { title: string; year: number | null } | null;
	/** Lücke, über der die Person gerade schwebt. */
	hover: number | null;
	/** `correct` steht vor dem Aufdecken nur beim Gamemaster. `late`: Die Zeit war um. */
	placed: { gap: number; correct: boolean | null; late: boolean; by: PlayerId | null } | null;
	revealed: boolean;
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
	practice: {
		events: [
			{ title: 'Gründung des Roten Kreuzes', year: 1863 },
			{ title: 'Erste Ausgabe der Tour de France', year: 1903 },
			{ title: 'Erste SMS der Welt', year: 1992 },
			{ title: 'Erfindung der Dampflokomotive', year: 1804 },
		],
	},
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		HOVER: { from: 'control', schema: z.number().int().min(0).max(60).nullable() },
		REVEAL: { from: 'gamemaster', schema: z.undefined() },
		PLACE: { from: 'control', schema: z.number().int().min(0).max(60) },
	},

	create(ctx, settings, saved?: { row: Event[]; team: TeamId | null }) {
		let row: Event[] = saved?.row ?? [];
		let card: Event | null = null;
		let hover: number | null = null;
		let placed: View['placed'] = null;
		let revealed = false;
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
			if (!placed || !revealed) return;
			if (!placed.correct) row = [];
			else if (card) add(card);
			ctx.turn.next();
			placed = null;
			revealed = false;
			card = null;
		}

		function next() {
			settle();
			while (row.length < settings.startCards) {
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
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, () => place(null));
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

			placed = { gap: gap ?? hover ?? row.length, correct, late: gap === null, by: player };
			hover = null;
			ctx.round.close(correct && player ? [player] : []);
			ctx.sound('place');
		}

		/** Erst jetzt sind das Jahr und das Urteil zu sehen. */
		function reveal() {
			if (!placed || revealed) return;
			revealed = true;
			ctx.sound(placed.correct ? 'right' : 'wrong');
			if (placed.correct) return;

			winner = ctx.teams.other(teamOnTurn()).id;
			ctx.teams.addPoints(winner, 1);
			if (ctx.teams.points(winner) >= settings.toWin) ctx.finish(winner);
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && !open && (!placed || revealed)) next();
				if (type === 'REVEAL') reveal();
				if (type === 'HOVER' && open) hover = payload as number | null;
				if (type === 'PLACE') place(payload as number);
			},
			repeat() {
				// Dieselbe Person bekommt eine andere Karte, die Reihe bleibt.
				open = false;
				placed = null;
				revealed = false;
				card = null;
				next();
			},
			view: (viewer): View => ({
				row,
				card: card && {
					title: card.title,
					year: !revealed && viewer.role !== 'gamemaster' ? null : card.year,
				},
				hover,
				placed:
					placed && !revealed && viewer.role !== 'gamemaster'
						? { ...placed, correct: null }
						: placed,
				revealed,
				open,
				winner,
				toWin: settings.toWin,
				left: ctx.remaining('events'),
			}),
			save: () => {
				const team = teamOnTurn();
				// Eine noch verdeckte Karte wird nach einem Neustart ersetzt.
				return placed && revealed
					? {
							row: placed.correct && card ? [...row, card].sort((a, b) => a.year - b.year) : [],
							team: ctx.teams.other(team).id,
						}
					: { row, team };
			},
			values: () => {
				const event = object({ title: ['Ereignis', text], year: ['Jahr', int(-5000, 2100)] });
				return {
					row: value(
						'Gelegte Karten',
						list(event),
						() => row,
						(next) => (row = next.sort((a, b) => a.year - b.year)),
						'Sortiert sich von selbst nach dem Jahr.',
					),
					card: value(
						'Neue Karte',
						orNone(event),
						() => card,
						(next) => (card = next),
					),
					hover: value(
						'Schwebt über Lücke',
						orNone(int(0, 60)),
						() => hover,
						(next) => (hover = next),
						'Zählt ab 0, ganz links beginnt es.',
					),
					placed: value(
						'Abgelegt',
						orNone(
							object({
								gap: ['Lücke', int(0, 60)],
								correct: ['Richtig', orNone(bool)],
								late: ['Zeit war um', bool],
								by: ['Von', orNone(player)],
							}),
						),
						() => placed,
						(next) => (placed = next),
					),
					revealed: value(
						'Aufgedeckt',
						bool,
						() => revealed,
						(next) => (revealed = next),
					),
					open: value(
						'Es wird gelegt',
						bool,
						() => open,
						(next) => (open = next),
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
