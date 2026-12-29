import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { z } from 'zod';
import words from './words.json';

interface Word {
	hint: string;
	word: string;
}
interface Settings {
	words: Word[];
	toWin: number;
	stepSeconds: number;
}
export interface View {
	hint: string | null;
	/** Nur die aufgedeckten Buchstaben, ohne Lücken. */
	text: string;
	answering: PlayerId | null;
	out: TeamId[];
	/** Vor der Auflösung nur beim Gamemaster. */
	word: string | null;
	solved: boolean;
	winner: TeamId | null;
	running: boolean;
	toWin: number;
	left: number;
}

/** So lange bleibt das volle Wort ohne Buzz stehen. */
const LAST_CHANCE_MS = 8_000;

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
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, { toWin, stepSeconds }) {
		const shown = new Set<number>();
		const out = new Set<TeamId>();
		let entry: Word | undefined;
		let letters: string[] = [];
		let answering: PlayerId | null = null;
		let winner: TeamId | null = null;
		let running = false;
		let stop = () => {};

		function step() {
			const hidden = letters.map((_, i) => i).filter((i) => !shown.has(i));
			if (hidden.length === 0) return end(null);
			shown.add(hidden[randomInt(hidden.length)]);
			ctx.buzzer.revealed();
			stop = ctx.clock.after(hidden.length === 1 ? LAST_CHANCE_MS : stepSeconds * 1000, step);
		}

		function listen() {
			ctx.buzzer.open((player) => {
				// Die Buchstaben halten an, solange geantwortet wird.
				stop();
				answering = player;
			});
			for (const team of out) ctx.buzzer.lock(team);
			stop = ctx.clock.after(stepSeconds * 1000, step);
		}

		function next() {
			const drawn = ctx.draw<Word>('words');
			if (!drawn) return ctx.finish();
			entry = drawn;
			// Ein grosser Buchstabe würde den Anfang verraten, ein Leerzeichen die Länge.
			letters = [...entry.word.toLocaleLowerCase('de').replace(/\s/g, '')];
			shown.clear();
			out.clear();
			answering = null;
			winner = null;
			running = true;
			ctx.round.open({ mute: 'opponents' });
			listen();
		}

		function end(player: PlayerId | null) {
			stop();
			running = false;
			answering = null;
			ctx.buzzer.close();
			ctx.round.close(player ? [player] : []);
			if (!player) return;
			winner = ctx.teams.of(player).id;
			ctx.teams.addPoints(winner, 1);
			ctx.sound('right');
			if (ctx.teams.points(winner) >= toWin) ctx.finish(winner);
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && !running) next();
				if (type === 'SKIP' && running) end(null);
				if (type === 'JUDGE' && answering) {
					const player = answering;
					if (payload) return end(player);
					answering = null;
					out.add(ctx.teams.of(player).id);
					ctx.sound('wrong');
					if (out.size === ctx.teams.all().length) end(null);
					else listen();
				}
			},
			repeat: next,
			view: (viewer): View => ({
				hint: entry?.hint ?? null,
				// Position und Wortlänge bleiben geheim.
				text: running ? letters.filter((_, i) => shown.has(i)).join('') : (entry?.word ?? ''),
				answering,
				out: [...out],
				word: entry && (!running || viewer.role === 'gamemaster') ? entry.word : null,
				solved: !!entry && !running,
				winner,
				running,
				toWin,
				left: ctx.remaining('words'),
			}),
		};
	},
} satisfies ServerGame<Settings>;
