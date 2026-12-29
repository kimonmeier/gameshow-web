import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, int, list, object, orNone, player, team, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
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
export interface View {
	number: number;
	tiles: Tile[];
	answering: PlayerId | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	name: string | null;
	running: boolean;
	solved: boolean;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

/** Schnelldurchlauf nach dem Buzz: gut eine Sekunde für alles. */
const RUSH_MS = 80;
const LAST_CHANCE_MS = 10_000;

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
			label: 'Bei «Ablehnen» punktet die Gegenseite',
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
		let forPlayers: Tile[] = [];
		let forStage: Tile[] = [];
		let answering: PlayerId | null = null;
		let running = false;
		let winner: TeamId | null = null;
		let stop = () => {};

		const cut = (photo: string[]) => photo.map((path, at) => ({ at, url: ctx.secretAsset(path) }));
		/** Baut die offenen Felder neu auf. Was die Bühne nicht zeigt, ist noch verdeckt. */
		function show(players: boolean[], stage: boolean[]) {
			forPlayers = tiles.filter(({ at }) => players[at]);
			forStage = tiles.filter(({ at }) => stage[at]);
			hidden = tiles.filter(({ at }) => !stage[at]);
		}
		const visible = (list: Tile[]) => tiles.map((tile) => list.some(({ at }) => at === tile.at));

		const draw = () => hidden.splice(randomInt(hidden.length), 1)[0];

		function step() {
			if (hidden.length === 0) return end(null);
			const tile = draw();
			forPlayers.push(tile);
			forStage.push(tile);
			ctx.buzzer.revealed();
			stop = ctx.clock.after(hidden.length ? settings.stepSeconds * 1000 : LAST_CHANCE_MS, step);
		}

		/** Bühne und Gamemaster sehen den Rest sofort, die Spieler erst mit dem Entscheid. */
		function rush() {
			if (hidden.length === 0) return;
			forStage.push(draw());
			stop = ctx.clock.after(RUSH_MS, rush);
		}

		function next() {
			const drawn = ctx.draw<Face>('faces');
			if (!drawn) return ctx.finish();
			face = drawn;
			number += 1;
			tiles = cut(face.photo);
			hidden = [...tiles];
			forPlayers = [];
			forStage = [];
			answering = null;
			winner = null;
			running = true;
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.open((player) => {
				stop();
				answering = player;
				rush();
			});
			stop = ctx.clock.after(1_000, step);
		}

		function end(team: TeamId | null, correct: PlayerId[] = []) {
			stop();
			running = false;
			answering = null;
			ctx.buzzer.close();
			forStage = [...forStage, ...hidden.splice(0)];
			forPlayers = forStage;
			winner = team;
			ctx.round.close(correct);
			if (!team) return;
			ctx.teams.addPoints(team, 1);
			if (ctx.teams.points(team) >= settings.toWin) ctx.finish(team);
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && !running) next();
				if (type === 'SKIP' && running) end(null);
				if (type === 'JUDGE' && answering) {
					const player = answering;
					const team = ctx.teams.of(player).id;
					ctx.sound(payload ? 'right' : 'wrong');
					if (payload) end(team, [player]);
					else end(settings.wrongGivesPoint ? ctx.teams.other(team).id : null);
				}
			},
			repeat: next,
			view: (viewer): View => ({
				number,
				tiles: viewer.role === 'player' ? forPlayers : forStage,
				answering,
				name: face && (!running || viewer.role === 'gamemaster') ? face.name : null,
				running,
				solved: !!face && !running,
				winner,
				toWin: settings.toWin,
				left: ctx.remaining('faces'),
			}),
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
							const [players, stage] = [visible(forPlayers), visible(forStage)];
							const same = JSON.stringify(next?.photo) === JSON.stringify(face?.photo);
							face = next ?? undefined;
							if (same) return;
							tiles = cut(face?.photo ?? []);
							show(players, stage);
						},
					),
					number: value(
						'Nummer der Runde',
						int(),
						() => number,
						(next) => (number = next),
					),
					forPlayers: value(
						'Offen bei den Spielern',
						list(bool, fields),
						() => visible(forPlayers),
						(next) => show(next, visible(forStage)),
					),
					forStage: value(
						'Offen auf der Bühne',
						list(bool, fields),
						() => visible(forStage),
						(next) => show(visible(forPlayers), next),
					),
					answering: value(
						'Antwortet gerade',
						orNone(player),
						() => answering,
						(next) => (answering = next),
					),
					running: value(
						'Es wird geraten',
						bool,
						() => running,
						(next) => (running = next),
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
