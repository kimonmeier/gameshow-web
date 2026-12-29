import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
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
			label: 'Bei «Ablehnen» punktet das andere Team',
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

	create(ctx, { toWin, stepSeconds, wrongGivesPoint }, saved?: { number: number }) {
		let number = saved?.number ?? 0;
		let face: Face | undefined;
		let hidden: Tile[] = [];
		let forPlayers: Tile[] = [];
		let forStage: Tile[] = [];
		let answering: PlayerId | null = null;
		let running = false;
		let winner: TeamId | null = null;
		let stop = () => {};

		const draw = () => hidden.splice(randomInt(hidden.length), 1)[0];

		function step() {
			if (hidden.length === 0) return end(null);
			const tile = draw();
			forPlayers.push(tile);
			forStage.push(tile);
			ctx.buzzer.revealed();
			stop = ctx.clock.after(hidden.length ? stepSeconds * 1000 : LAST_CHANCE_MS, step);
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
			hidden = face.photo.map((path, at) => ({ at, url: ctx.secretAsset(path) }));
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
			if (ctx.teams.points(team) >= toWin) ctx.finish(team);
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
					else end(wrongGivesPoint ? ctx.teams.other(team).id : null);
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
				toWin,
				left: ctx.remaining('faces'),
			}),
			save: () => ({ number }),
		};
	},
} satisfies ServerGame<Settings>;
