import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, orNone, player, setValue, team, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { award } from '../../shared/award';

interface Country {
	code: string;
	name: string;
	continent: string;
	/** Praktisch dieselbe Flagge, etwa Monaco und Indonesien. */
	twins: string[];
}
interface Settings {
	seconds: number;
	toWin: number;
	wrongGivesPoint: boolean;
	continent: string;
	/** Nur in der Testrunde: Es kommen genau diese Länder. */
	only?: string[];
}
export type Step = 'waiting' | 'open' | 'closed' | 'buzzed' | 'rush' | 'solved';
export interface View {
	number: number;
	step: Step;
	flag: string | null;
	answering: PlayerId | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	country: string | null;
	/** Länder mit derselben Flagge, nur für den Gamemaster. */
	twins: string[];
	/** Das Urteil des Gamemasters, bis zur Auflösung kennt nur er es. */
	right: boolean | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
}
interface Saved {
	number: number;
	asked: string[];
}

/** Nach dem Urteil bleibt es kurz spannend. So lang ist auch der Trommelwirbel. */
const PAUSE_MS = 1_250;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'seconds',
			label: 'Zeit pro Flagge',
			type: 'number',
			unit: 's',
			default: 20,
			min: 3,
			max: 120,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 5, min: 1, max: 20 },
		{
			key: 'wrongGivesPoint',
			label: 'Bei «Falsch» punktet die Gegenseite',
			type: 'boolean',
			default: true,
		},
		{
			key: 'continent',
			label: 'Länder aus',
			type: 'select',
			default: 'all',
			options: [
				{ value: 'all', label: 'der ganzen Welt' },
				{ value: 'EU', label: 'Europa' },
				{ value: 'AF', label: 'Afrika' },
				{ value: 'AS', label: 'Asien' },
				{ value: 'AM', label: 'Amerika' },
				{ value: 'OC', label: 'Ozeanien' },
			],
		},
	],
	practice: { only: ['ch'] },
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		SKIP: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		const countries: Country[] = JSON.parse(ctx.secretText('laender.json'));
		const byCode = new Map(countries.map((country) => [country.code, country]));
		const asked = new Set(saved?.asked);
		let number = saved?.number ?? 0;
		let step: Step = 'waiting';
		let country: Country | undefined;
		let flag: string | null = null;
		let answering: PlayerId | null = null;
		let right: boolean | null = null;
		let winner: TeamId | null = null;
		let stop = () => {};

		const fresh = () =>
			countries.filter(
				({ code, continent }) =>
					!asked.has(code) &&
					(settings.only?.includes(code) ??
						(settings.continent === 'all' || continent === settings.continent)),
			);

		function use(next: Country | undefined) {
			country = next;
			// Zufallsadresse: Aus «ci.svg» könnte sonst jeder die Lösung ablesen.
			flag = next ? ctx.secretAsset(`flaggen/${next.code}.svg`) : null;
		}

		function next() {
			const pool = fresh();
			if (!pool.length) return ctx.finish();
			use(pool[randomInt(pool.length)]);
			asked.add(country!.code);
			number += 1;
			answering = null;
			right = null;
			winner = null;
			step = 'open';
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			stop = ctx.clock.countdown(settings.seconds * 1000, () => {
				// Die Zeit ist um. Was es war, zeigt der Gamemaster.
				step = 'closed';
				ctx.buzzer.close();
				ctx.round.close();
			});
			ctx.buzzer.open((player) => {
				stop();
				answering = player;
				step = 'buzzed';
			});
			ctx.buzzer.revealed();
		}

		function judge(verdict: boolean) {
			right = verdict;
			step = 'rush';
			ctx.round.close(verdict && answering ? [answering] : []);
			ctx.sound('suspense');
			stop = ctx.clock.after(PAUSE_MS, solve);
		}
		function solve() {
			stop();
			step = 'solved';
			ctx.buzzer.close();
			ctx.round.close();
			if (answering && right !== null) winner = award(ctx, answering, right, settings);
			else ctx.sound('reveal');
		}

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
				if (type === 'SKIP' && (step === 'open' || step === 'closed')) solve();
				if (type === 'JUDGE' && step === 'buzzed') judge(payload as boolean);
			},
			repeat() {
				number = Math.max(number - 1, 0);
				next();
			},
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				const knows = master || step === 'solved';
				return {
					number,
					step,
					flag,
					answering,
					country: country && knows ? country.name : null,
					twins: master ? (country?.twins ?? []).map((code) => byCode.get(code)!.name) : [],
					right: knows ? right : null,
					winner,
					toWin: settings.toWin,
					left: fresh().length,
				};
			},
			// Eine angefangene Flagge wird nach einem Neustart ersetzt.
			save: (): Saved => ({
				number: step === 'waiting' || step === 'solved' ? number : number - 1,
				asked: [...asked],
			}),
			values: () => {
				const names = choice(Object.fromEntries(countries.map(({ code, name }) => [code, name])));
				return {
					number: value(
						'Nummer der Flagge',
						int(),
						() => number,
						(next) => (number = next),
					),
					step: value(
						'Abschnitt',
						choice({
							waiting: 'noch keine Flagge',
							open: 'es wird geraten',
							closed: 'die Zeit ist um',
							buzzed: 'jemand antwortet',
							rush: 'gleich wird aufgelöst',
							solved: 'aufgelöst',
						}),
						() => step,
						(next: Step) => (step = next),
					),
					country: value(
						'Gesuchtes Land',
						orNone(names),
						() => country?.code ?? null,
						(next) => {
							if (next !== (country?.code ?? null)) use(next ? byCode.get(next) : undefined);
						},
					),
					asked: setValue('Schon gefragt', names, asked),
					answering: value(
						'Antwortet gerade',
						orNone(player),
						() => answering,
						(next) => (answering = next),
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
