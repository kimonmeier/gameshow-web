import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import {
	bool,
	choice,
	int,
	list,
	orNone,
	player,
	playerValue,
	setValue,
	value,
} from 'gameshow-sdk/values';
import { z } from 'zod';

interface Country {
	code: string;
	name: string;
	continent: string;
	/** Länder mit ähnlicher Flagge, die ähnlichste zuerst. */
	similar: string[];
	/** Praktisch dieselbe Flagge, etwa Monaco und Indonesien. Nie zusammen in einer Frage. */
	twins: string[];
}
interface Settings {
	questions: number;
	seconds: number;
	continent: string;
	difficulty: 'easy' | 'hard';
}
export interface View {
	mode: 'waiting' | 'question' | 'duel';
	number: number;
	total: number;
	country: string | null;
	flags: string[];
	open: boolean;
	/** Wer schon gewählt hat, nie was. */
	picked: PlayerId[];
	mine: number | null;
	picks: { player: PlayerId; flag: number }[] | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	correct: number | null;
	answering: PlayerId | null;
}
interface Saved {
	number: number;
	asked: string[];
}

const CHOICES = 6;

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'questions', label: 'Fragen', type: 'number', default: 8, min: 1, max: 40 },
		{
			key: 'seconds',
			label: 'Zeit pro Frage',
			type: 'number',
			unit: 's',
			default: 10,
			min: 3,
			max: 60,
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
		{
			key: 'difficulty',
			label: 'Falsche Flaggen',
			type: 'select',
			default: 'hard',
			options: [
				{ value: 'hard', label: 'sehr ähnlich' },
				{ value: 'easy', label: 'zufällig' },
			],
		},
	],
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		PICK: {
			from: 'player',
			schema: z
				.number()
				.int()
				.min(0)
				.max(CHOICES - 1),
		},
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
	},

	create(ctx, settings, saved?: Saved) {
		const countries: Country[] = JSON.parse(ctx.secretText('laender.json'));
		const byCode = new Map(countries.map((country) => [country.code, country]));
		const pool = () =>
			countries.filter(
				({ continent }) => settings.continent === 'all' || continent === settings.continent,
			);
		const total = () => Math.min(settings.questions, pool().length);
		const asked = new Set(saved?.asked);
		const picks = new Map<PlayerId, number>();
		let number = saved?.number ?? 0;
		let mode: View['mode'] = 'waiting';
		let country: Country | undefined;
		let choices: Country[] = [];
		let flags: string[] = [];
		let correct = 0;
		let open = false;
		let answering: PlayerId | null = null;
		let stopClock = () => {};

		// Zufallsadressen: Aus „ci.svg“ könnte sonst jeder die Lösung ablesen.
		const flagOf = ({ code }: Country) => ctx.secretAsset(`flaggen/${code}.svg`);

		function offer(next: Country[]) {
			choices = next;
			flags = choices.map(flagOf);
		}

		function drawCountry(): Country {
			const fresh = pool().filter(({ code }) => !asked.has(code));
			const from = fresh.length ? fresh : countries.filter(({ code }) => !asked.has(code));
			const drawn = from[randomInt(from.length)];
			asked.add(drawn.code);
			return drawn;
		}

		function wrongOnes({ code, similar, twins }: Country): Country[] {
			const others =
				settings.difficulty === 'hard'
					? similar.slice(0, 9)
					: countries.map((c) => c.code).filter((c) => c !== code && !twins.includes(c));
			const result: Country[] = [];
			while (result.length < CHOICES - 1) {
				const [picked] = others.splice(randomInt(others.length), 1);
				result.push(byCode.get(picked)!);
			}
			return result;
		}

		function ask() {
			country = drawCountry();
			number += 1;
			picks.clear();
			correct = randomInt(CHOICES);
			const mixed = wrongOnes(country);
			mixed.splice(correct, 0, country);
			offer(mixed);
			mode = 'question';
			open = true;
			ctx.round.open({ mute: 'everyone' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, reveal);
		}

		/** Gleichstand nach der letzten Frage: Eine Flagge, wer sie kennt, buzzert. */
		function duel() {
			country = drawCountry();
			offer([country]);
			mode = 'duel';
			open = true;
			answering = null;
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.open((player) => {
				answering = player;
			});
			ctx.buzzer.revealed();
		}

		function reveal() {
			if (!open || mode !== 'question') return;
			open = false;
			stopClock();
			const right = [...picks].filter(([, flag]) => flag === correct).map(([id]) => id);
			for (const player of right) ctx.teams.addPoints(ctx.teams.of(player).id, 1);
			ctx.round.close(right);
			ctx.sound('reveal');

			const [a, b] = ctx.teams.all().map(({ id }) => ctx.teams.points(id));
			if (number >= total() && a !== b) ctx.finish();
		}

		const everyonePicked = () => {
			const present = ctx.players.all().filter((p) => p.connected);
			return present.length > 0 && present.every((p) => picks.has(p.id));
		};

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT' && !open) {
					if (number >= total()) duel();
					else ask();
				}
				if (type === 'PICK' && player && open && mode === 'question' && !picks.has(player)) {
					picks.set(player, payload as number);
					if (everyonePicked()) reveal();
				}
				if (type === 'JUDGE' && answering) {
					const team = ctx.teams.of(answering).id;
					const winner = payload ? team : ctx.teams.other(team).id;
					open = false;
					ctx.round.close(payload ? [answering] : []);
					ctx.sound(payload ? 'right' : 'wrong');
					ctx.finish(winner);
				}
			},
			onPresence() {
				if (open && mode === 'question' && everyonePicked()) reveal();
			},
			repeat() {
				open = false;
				if (mode === 'duel') return duel();
				number -= 1;
				ask();
			},
			view: (viewer): View => {
				const knows = !open || viewer.role === 'gamemaster';
				return {
					mode,
					number,
					total: total(),
					country: country && (mode !== 'duel' || knows) ? country.name : null,
					flags,
					open,
					picked: [...picks.keys()],
					mine: viewer.role === 'player' ? (picks.get(viewer.id) ?? null) : null,
					picks: open ? null : [...picks].map(([player, flag]) => ({ player, flag })),
					correct: country && mode === 'question' && knows ? correct : null,
					answering,
				};
			},
			// Eine angefangene Frage wird nach einem Neustart ersetzt.
			save: (): Saved => ({
				number: open && mode === 'question' ? number - 1 : number,
				asked: [...asked],
			}),
			values: () => {
				const names = choice(Object.fromEntries(countries.map(({ code, name }) => [code, name])));
				return {
					mode: value(
						'Abschnitt',
						choice({ waiting: 'noch keine Frage', question: 'Frage', duel: 'Buzzerfrage' }),
						() => mode,
						(next) => (mode = next),
					),
					number: value(
						'Nummer der Frage',
						int(),
						() => number,
						(next) => (number = next),
					),
					country: value(
						'Gesuchtes Land',
						orNone(names),
						() => country?.code ?? null,
						(next) => (country = next ? byCode.get(next) : undefined),
					),
					choices: value(
						'Gezeigte Flaggen',
						list(names),
						() => choices.map(({ code }) => code),
						(next) => offer(next.map((code) => byCode.get(code)!)),
					),
					correct: value(
						'Richtige Flagge',
						int(0, CHOICES - 1),
						() => correct,
						(next) => (correct = next),
						'Zählt ab 0, oben links beginnt es.',
					),
					picks: playerValue('Gewählte Flagge', int(0, CHOICES - 1), picks, 'Zählt ab 0.'),
					open: value(
						'Es wird geraten',
						bool,
						() => open,
						(next) => (open = next),
					),
					asked: setValue('Schon gefragt', names, asked),
					answering: value(
						'Antwortet gerade',
						orNone(player),
						() => answering,
						(next) => (answering = next),
					),
				};
			},
		};
	},
} satisfies ServerGame<Settings>;
