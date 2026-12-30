import type { ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, orNone, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { BETS, GIVEN, hits, WORDS } from '../bets';
import songs from './songs.json';

interface Song {
	title: string;
	text: string;
}
interface Settings {
	rounds: number;
	betSeconds: number;
	reciteSeconds: number;
	songs: Song[];
}
interface Saved {
	number: number;
}
/** `bet`: Die Gegenseite wettet. `recite`: Es wird aufgesagt. `done`: Schluss, der Rest folgt einzeln. */
type Step = 'waiting' | 'bet' | 'recite' | 'done';

export interface View {
	number: number;
	rounds: number;
	left: number;
	step: Step;
	reciters: TeamId | null;
	title: string | null;
	given: string;
	/** Die nächsten Wörter. Was noch niemand gesagt hat, ist `null`. */
	words: (string | null)[];
	said: number;
	/** Das erste falsche Wort. */
	mistake: number | null;
	/** Nur für die Wettenden und den Gamemaster, bis er sie aufdeckt. */
	bet: number | null;
	placed: boolean;
	betShown: boolean;
	/** Die Punkte fürs Aufsagen sind verteilt. */
	counted: boolean;
	textShown: boolean;
	late: boolean;
	drums: number;
}

/** Die Wette bleibt bis zum Aufdecken im eigenen Team. */
export const personal = ['bet'];

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'rounds', label: 'Runden', type: 'number', default: 4, min: 1, max: 20 },
		{
			key: 'betSeconds',
			label: 'Zeit zum Wetten',
			type: 'number',
			unit: 's',
			default: 20,
			min: 5,
			max: 120,
		},
		{
			key: 'reciteSeconds',
			label: 'Zeit zum Aufsagen',
			type: 'number',
			unit: 's',
			default: 60,
			min: 10,
			max: 300,
		},
		{
			key: 'songs',
			label: 'Lieder',
			type: 'list',
			min: 1,
			help: `Die ersten ${GIVEN} Wörter stehen da, die nächsten ${WORDS} sind gesucht. Im Stream nur Lieder zeigen, die nicht mehr geschützt sind.`,
			default: songs,
			fields: [
				{ key: 'title', label: 'Lied', type: 'text' },
				{ key: 'text', label: 'Anfang des Textes', type: 'text', long: true },
			],
		},
	],
	check: ({ songs }) =>
		songs.flatMap(({ title, text }) =>
			text.split(/\s+/).filter(Boolean).length < GIVEN + WORDS
				? [`«${title}» braucht mindestens ${GIVEN + WORDS} Wörter.`]
				: [],
		),
	practice: {
		rounds: 1,
		songs: [
			{
				title: 'Bruder Jakob',
				text: 'Bruder Jakob, Bruder Jakob, schläfst du noch? Schläfst du noch? Hörst du nicht die Glocken? Hörst du nicht die Glocken?',
			},
		],
	},
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		BET: {
			from: 'player',
			schema: z
				.number()
				.int()
				.min(0)
				.max(BETS.length - 1),
		},
		/** Die Wette steht, jetzt wird aufgesagt. */
		START: { from: 'gamemaster', schema: z.undefined() },
		/** So viele Wörter vom Anfang an waren richtig. */
		SAID: { from: 'gamemaster', schema: z.number().int().min(0).max(WORDS) },
		/** Falsches Wort, Zeit um oder alles geschafft. */
		END: { from: 'gamemaster', schema: z.undefined() },
		DRUM: { from: 'gamemaster', schema: z.undefined() },
		COUNT: { from: 'gamemaster', schema: z.undefined() },
		SHOWBET: { from: 'gamemaster', schema: z.undefined() },
		TEXT: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		let song: Song = { title: '', text: '' };
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let said = 0;
		let bet: number | null = null;
		let betShown = false;
		let counted = false;
		let textShown = false;
		let late = false;
		let drums = 0;
		let stop = () => {};

		const all = () => song.text.split(/\s+/).filter(Boolean);
		const reciters = () => ctx.teams.all()[Math.max(number - 1, 0) % 2].id;
		/** Beide Seiten haben ihre Punkte. */
		const settled = () => step === 'done' && counted && (betShown || bet === null);

		function next() {
			stop();
			if (number >= settings.rounds) return ctx.finish();
			const drawn = ctx.draw<Song>('songs');
			if (!drawn) return ctx.finish();
			song = drawn;
			number += 1;
			step = 'bet';
			said = 0;
			bet = null;
			betShown = false;
			counted = false;
			textShown = false;
			ctx.sound('question');
			// Wer aufsagt, soll die Beratung über die Wette nicht hören.
			ctx.round.open({ mute: 'opponents' });
			wait(settings.betSeconds);
		}
		function wait(seconds: number) {
			stop();
			late = false;
			stop = ctx.clock.countdown(seconds * 1000, () => (late = true));
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT' && (step === 'waiting' || settled())) next();
				else if (type === 'BET' && step === 'bet' && player) {
					if (ctx.teams.of(player).id === reciters()) return;
					if (bet === null) ctx.sound('lock');
					bet = payload as number;
				} else if (type === 'START' && step === 'bet') {
					step = 'recite';
					ctx.round.close();
					ctx.round.open();
					ctx.sound('reveal');
					wait(settings.reciteSeconds);
				} else if (type === 'SAID' && (step === 'recite' || (step === 'done' && !counted))) {
					// Zählt die Wette schon, steht die Zahl fest.
					if (betShown) return;
					said = payload as number;
					ctx.sound('letter');
				} else if (type === 'END' && step === 'recite') {
					stop();
					step = 'done';
					ctx.round.close();
					ctx.sound(said < WORDS ? 'wrong' : 'right');
				} else if (type === 'DRUM' && step === 'done' && !settled()) {
					drums += 1;
					ctx.sound('suspense');
				} else if (type === 'COUNT' && step === 'done' && !counted) {
					counted = true;
					ctx.sound('place');
					ctx.teams.addPoints(reciters(), said);
				} else if (type === 'SHOWBET' && step === 'done' && !betShown && bet !== null) {
					betShown = true;
					const right = hits(bet, said);
					ctx.sound(right ? 'right' : 'wrong');
					if (right) ctx.teams.addPoints(ctx.teams.other(reciters()).id, BETS[bet].points);
				} else if (type === 'TEXT' && step === 'done' && !textShown) {
					textShown = true;
					ctx.sound('flip');
				}
			},
			repeat() {
				number = Math.max(number - 1, 0);
				next();
			},
			view(viewer): View {
				const master = viewer.role === 'gamemaster';
				const words = all();
				const knows =
					master || betShown || (viewer.role === 'player' && viewer.team !== reciters());
				return {
					number,
					rounds: settings.rounds,
					left: Math.min(settings.rounds - number, ctx.remaining('songs')),
					step,
					reciters: step === 'waiting' ? null : reciters(),
					title: song.title || null,
					given: words.slice(0, GIVEN).join(' '),
					words: words
						.slice(GIVEN, GIVEN + WORDS)
						.map((word, at) => (master || textShown || at < said ? word : null)),
					said,
					mistake: step === 'done' && said < WORDS ? said : null,
					bet: knows ? bet : null,
					placed: bet !== null,
					betShown,
					counted,
					textShown,
					late,
					drums,
				};
			},
			save: (): Saved => ({ number: step === 'waiting' || settled() ? number : number - 1 }),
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
						waiting: 'noch kein Lied',
						bet: 'es wird gewettet',
						recite: 'es wird aufgesagt',
						done: 'Schluss',
					}),
					() => step,
					(next) => (step = next),
				),
				title: value(
					'Lied',
					text,
					() => song.title,
					(title) => (song = { ...song, title }),
				),
				text: value(
					'Text',
					text,
					() => song.text,
					(text) => (song = { ...song, text }),
				),
				said: value(
					'Richtige Wörter',
					int(0, WORDS),
					() => said,
					(next) => (said = next),
				),
				bet: value(
					'Wette',
					orNone(int(0, BETS.length - 1)),
					() => bet,
					(next) => (bet = next),
					'0 ist die tiefste Stufe, 2 die höchste.',
				),
				betShown: value(
					'Wette ist aufgedeckt',
					bool,
					() => betShown,
					(next) => (betShown = next),
				),
				counted: value(
					'Punkte fürs Aufsagen sind verteilt',
					bool,
					() => counted,
					(next) => (counted = next),
				),
				textShown: value(
					'Ganzer Text ist zu sehen',
					bool,
					() => textShown,
					(next) => (textShown = next),
				),
				late: value(
					'Zeit ist um',
					bool,
					() => late,
					(next) => (late = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
