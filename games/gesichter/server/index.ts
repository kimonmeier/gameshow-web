import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import {
	bool,
	choice,
	int,
	list,
	object,
	orNone,
	player,
	team,
	text,
	value,
} from 'gameshow-sdk/values';
import { z } from 'zod';
import { award } from '../../shared/award';
import faces from './faces.json';

interface Face {
	name: string;
	photo: string[];
}
interface Settings {
	faces: Face[];
	toWin: number;
	stepSeconds: number;
	wrongGivesPoint: boolean;
}
export interface Tile {
	at: number;
	url: string;
}
export type Step = 'waiting' | 'open' | 'buzzed' | 'rush' | 'solved';
export interface View {
	number: number;
	step: Step;
	tiles: Tile[];
	answering: PlayerId | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	name: string | null;
	/** Das Urteil des Gamemasters, bis zur Auflösung kennt nur er es. */
	right: boolean | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

/** Nach dem Urteil drehen sich die restlichen Felder in diesem Tempo um. */
const RUSH_MS = 90;
/** Das ganze Bild steht kurz da, bevor Ton und Punkt kommen. */
const PAUSE_MS = 800;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'stepSeconds',
			label: 'Neues Feld alle',
			type: 'number',
			unit: 's',
			default: 3,
			min: 0.5,
			max: 15,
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
			key: 'faces',
			label: 'Gesichter',
			help: 'Zeige im Stream nur Bilder, die du verwenden darfst. Freunde vorher fragen.',
			type: 'list',
			min: 1,
			default: faces,
			fields: [
				{ key: 'name', label: 'Name', type: 'text' },
				{ key: 'photo', label: 'Foto', type: 'image', tiles: 4 },
			],
		},
	],
	practice: {
		faces: [
			{
				name: 'Frosch',
				photo: Array.from(
					{ length: 16 },
					(_, at) => `secret/beispiele/test-${String(at + 1).padStart(2, '0')}.webp`,
				),
			},
		],
	},
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: { number: number }) {
		let number = saved?.number ?? 0;
		let face: Face | undefined;
		let tiles: Tile[] = [];
		let hidden: Tile[] = [];
		let open: Tile[] = [];
		let answering: PlayerId | null = null;
		let step: Step = 'waiting';
		let right: boolean | null = null;
		let winner: TeamId | null = null;
		let stop = () => {};

		const cut = (photo: string[]) => photo.map((path, at) => ({ at, url: ctx.secretAsset(path) }));
		function show(visible: boolean[]) {
			open = tiles.filter(({ at }) => visible[at]);
			hidden = tiles.filter(({ at }) => !visible[at]);
		}
		const visible = () => tiles.map((tile) => open.some(({ at }) => at === tile.at));

		/** Dreht ein zufälliges Feld um. `false`, wenn alle offen sind. */
		function turn(): boolean {
			const [tile] = hidden.length ? hidden.splice(randomInt(hidden.length), 1) : [];
			if (!tile) return false;
			open.push(tile);
			ctx.sound('flip');
			return true;
		}

		/** Ist das ganze Bild offen, wartet es auf einen Buzz oder den Gamemaster. */
		function proceed() {
			if (!turn()) return;
			ctx.buzzer.revealed();
			stop = ctx.clock.after(settings.stepSeconds * 1000, proceed);
		}

		function next() {
			const drawn = ctx.draw<Face>('faces');
			if (!drawn) return ctx.finish();
			face = drawn;
			number += 1;
			tiles = cut(face.photo);
			hidden = [...tiles];
			open = [];
			answering = null;
			right = null;
			winner = null;
			step = 'open';
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.open((player) => {
				stop();
				answering = player;
				step = 'buzzed';
			});
			stop = ctx.clock.after(1_000, proceed);
		}

		/** Der Rest dreht sich schnell um, erst danach ist klar, ob es gestimmt hat. */
		function judge(verdict: boolean | null) {
			stop();
			right = verdict;
			step = 'rush';
			ctx.round.close(verdict && answering ? [answering] : []);
			rush();
		}
		function rush() {
			if (turn()) stop = ctx.clock.after(RUSH_MS, rush);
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
			// Bühne, Spieler und Gamemaster sehen immer dieselben Felder.
			view: ({ role }): View => {
				const knows = step === 'solved' || role === 'gamemaster';
				return {
					number,
					step,
					tiles: open,
					answering,
					name: face && knows ? face.name : null,
					right: knows ? right : null,
					winner,
					toWin: settings.toWin,
					left: ctx.remaining('faces'),
				};
			},
			save: () => ({ number }),
			values: () => {
				const fields = tiles.map((_, at) => `Feld ${at + 1}`);
				return {
					face: value(
						'Gesuchte Person',
						orNone(
							object({
								name: ['Name', text],
								photo: [
									'Foto, Feld für Feld',
									list(
										text,
										face?.photo.map((_, i) => `Feld ${i + 1}`),
									),
								],
							}),
						),
						() => face ?? null,
						(next) => {
							const before = visible();
							const same = JSON.stringify(next?.photo) === JSON.stringify(face?.photo);
							face = next ?? undefined;
							if (same) return;
							tiles = cut(face?.photo ?? []);
							show(before);
						},
					),
					number: value(
						'Nummer der Runde',
						int(),
						() => number,
						(next) => (number = next),
					),
					open: value('Offene Felder', list(bool, fields), visible, show),
					answering: value(
						'Antwortet gerade',
						orNone(player),
						() => answering,
						(next) => (answering = next),
					),
					step: value(
						'Abschnitt',
						choice({
							waiting: 'noch kein Gesicht',
							open: 'es wird geraten',
							buzzed: 'jemand antwortet',
							rush: 'die Felder drehen sich um',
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
