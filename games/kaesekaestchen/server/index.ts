import type { ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, list, orNone, team, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { around, lineCount } from '../field';

interface Settings {
	toWin: number;
	lineSeconds: number;
	size: string;
}
type Step = 'waiting' | 'ready' | 'play' | 'decided' | 'solved';
interface Saved {
	number: number;
}
export interface View {
	number: number;
	toWin: number;
	step: Step;
	size: number;
	starter: TeamId | null;
	lines: (TeamId | null)[];
	boxes: (TeamId | null)[];
	/** Die zuletzt gezogene Linie. */
	last: number | null;
	/** Vorschlag aus dem eigenen Team. */
	hint: number | null;
	/** Die Zeit ist um, der Gamemaster entscheidet. */
	late: boolean;
	/** Wer die Runde gewonnen hat, sobald das Ergebnis gezeigt ist. */
	winner: TeamId | null;
	/** Nur für den Gamemaster. */
	ahead: TeamId | null;
	over: boolean;
	drums: number;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'toWin', label: 'Runden zum Sieg', type: 'number', default: 2, min: 1, max: 5 },
		{
			key: 'lineSeconds',
			label: 'Zeit pro Linie',
			type: 'number',
			unit: 's',
			default: 20,
			min: 3,
			max: 120,
		},
		{
			key: 'size',
			label: 'Spielfeld',
			type: 'select',
			default: '5',
			help: 'Die Anzahl ist immer ungerade, damit es kein Unentschieden gibt.',
			options: [
				{ value: '3', label: '3 mal 3 Kästchen' },
				{ value: '5', label: '5 mal 5 Kästchen' },
				{ value: '7', label: '7 mal 7 Kästchen' },
			],
		},
	],
	practice: { toWin: 1, size: '3' },
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		START: { from: 'gamemaster', schema: z.undefined() },
		/** Wer dran ist, zieht eine Linie. Der Partner schlägt nur eine vor. */
		LINE: { from: 'player', schema: z.number().int().min(0).max(200) },
		/** Trotz abgelaufener Zeit weiterspielen. */
		AGAIN: { from: 'gamemaster', schema: z.undefined() },
		LOST: { from: 'gamemaster', schema: z.undefined() },
		DRUM: { from: 'gamemaster', schema: z.undefined() },
		RESULT: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		let size = Number(settings.size);
		let lines: (TeamId | null)[] = [];
		let boxes: (TeamId | null)[] = [];
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let last: number | null = null;
		let hint: number | null = null;
		let late = false;
		let ahead: TeamId | null = null;
		let drums = 0;
		let stop = () => {};

		const starter = () => ctx.teams.all()[Math.max(number - 1, 0) % 2].id;
		const champion = () => ctx.teams.all().find(({ id }) => ctx.teams.points(id) >= settings.toWin);

		function next() {
			const first = champion();
			if (first) return ctx.finish(first.id);
			stop();
			ctx.turn.stop();
			size = Number(settings.size);
			lines = Array.from({ length: lineCount(size) }, () => null);
			boxes = Array.from({ length: size * size }, () => null);
			number += 1;
			step = 'ready';
			last = null;
			hint = null;
			late = false;
			ahead = null;
			ctx.sound('question');
		}
		function wait() {
			stop();
			late = false;
			hint = null;
			stop = ctx.clock.countdown(settings.lineSeconds * 1000, () => (late = true));
		}
		function draw(at: number, owner: TeamId) {
			lines[at] = owner;
			last = at;
			const closed = boxes.flatMap((box, index) =>
				!box && around(size, index).every((line) => lines[line]) ? [index] : [],
			);
			for (const box of closed) boxes[box] = owner;
			ctx.sound(closed.length ? 'reveal' : 'place');

			if (boxes.filter((box) => box === owner).length > boxes.length / 2) return decide(owner);
			ctx.turn.next();
			// Wer ein Kästchen schliesst, ist nochmals dran. Im Team übernimmt der Partner.
			if (closed.length) ctx.turn.give(owner);
			wait();
		}
		function decide(winner: TeamId) {
			stop();
			ahead = winner;
			hint = null;
			step = 'decided';
			ctx.turn.stop();
			ctx.round.close();
		}

		return {
			onMessage(type, payload, player) {
				const current = ctx.turn.current();
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				else if (type === 'START' && step === 'ready') {
					step = 'play';
					ctx.round.open();
					ctx.turn.give(starter());
					wait();
				} else if (type === 'LINE' && step === 'play' && !late && player && current) {
					const at = payload as number;
					const owner = ctx.teams.of(player).id;
					if (at >= lines.length || lines[at] || owner !== ctx.teams.of(current).id) return;
					if (player === current) draw(at, owner);
					else {
						hint = hint === at ? null : at;
						ctx.sound('letter');
					}
				} else if (type === 'AGAIN' && step === 'play' && late) wait();
				else if (type === 'LOST' && step === 'play' && late && current)
					decide(ctx.teams.other(ctx.teams.of(current).id).id);
				else if (type === 'DRUM' && step === 'decided') {
					drums += 1;
					ctx.sound('suspense');
				} else if (type === 'RESULT' && step === 'decided' && ahead) {
					step = 'solved';
					ctx.sound('right');
					ctx.teams.addPoints(ahead, 1);
				}
			},
			repeat() {
				number = Math.max(number - 1, 0);
				next();
			},
			view: ({ role }): View => ({
				number,
				toWin: settings.toWin,
				step,
				size,
				starter: step === 'waiting' ? null : starter(),
				lines,
				boxes,
				last,
				hint,
				late,
				winner: step === 'solved' ? ahead : null,
				ahead: role === 'gamemaster' ? ahead : null,
				over: step === 'solved' && !!champion(),
				drums,
			}),
			save: (): Saved => ({
				number: step === 'waiting' || step === 'solved' ? number : number - 1,
			}),
			values: () => ({
				number: value(
					'Nummer der Runde',
					int(),
					() => number,
					(next) => (number = next),
				),
				step: value(
					'Abschnitt',
					choice({
						waiting: 'noch kein Feld',
						ready: 'Feld liegt bereit',
						play: 'es wird gezogen',
						decided: 'Runde ist entschieden',
						solved: 'Ergebnis ist gezeigt',
					}),
					() => step,
					(next) => (step = next),
				),
				lines: value(
					'Linien',
					list(
						orNone(team),
						lines.map((_, at) => `Linie ${at + 1}`),
					),
					() => lines,
					(next) => (lines = next),
					'Zuerst alle waagrechten von oben nach unten, dann alle senkrechten.',
				),
				boxes: value(
					'Kästchen',
					list(
						orNone(team),
						boxes.map((_, at) => `Kästchen ${at + 1}`),
					),
					() => boxes,
					(next) => (boxes = next),
				),
				last: value(
					'Letzte Linie',
					orNone(int(0, 200)),
					() => last,
					(next) => (last = next),
				),
				hint: value(
					'Vorgeschlagene Linie',
					orNone(int(0, 200)),
					() => hint,
					(next) => (hint = next),
				),
				late: value(
					'Zeit ist um',
					bool,
					() => late,
					(next) => (late = next),
				),
				ahead: value(
					'Gewinnt die Runde',
					orNone(team),
					() => ahead,
					(next) => (ahead = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
