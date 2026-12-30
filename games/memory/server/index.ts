import { randomInt } from 'node:crypto';
import type { ServerGame, TeamId } from 'gameshow-sdk';
import { bool, choice, int, list, object, orNone, team, text, value } from 'gameshow-sdk/values';
import { z } from 'zod';
import { MOTIFS } from '../motifs';

interface Settings {
	rounds: number;
	grid: string;
	images: { image: string }[];
}
interface Card {
	motif: number;
	owner: TeamId | null;
}
interface Saved {
	cards: Card[];
	motifs: Motif[];
	roundsLeft: number;
	columns?: number;
}
/** Mitgeliefertes Zeichen oder Pfad eines eigenen Bildes. */
type Motif = { icon: string } | { image: string };
export type Face = { icon: string } | { url: string };

export interface View {
	columns: number;
	cards: { face: Face | null; owner: TeamId | null; open: boolean }[];
	roundsLeft: number;
	finished: boolean;
	last: 'pair' | 'miss' | null;
}

/** So lange stehen zwei verschiedene Karten nach dem Auswerten noch da. */
const BACK_MS = 1_000;

export function shuffle<T>(items: T[]): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = randomInt(i + 1);
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{ key: 'rounds', label: 'Runden', type: 'number', default: 1, min: 1, max: 3 },
		{
			key: 'grid',
			label: 'Spielfeld',
			type: 'select',
			default: '6x4',
			options: [
				{ value: '4x3', label: '12 Karten' },
				{ value: '5x4', label: '20 Karten' },
				{ value: '6x4', label: '24 Karten' },
				{ value: '8x4', label: '32 Karten' },
				{ value: '7x6', label: '42 Karten' },
			],
		},
		{
			key: 'images',
			label: 'Eigene Bilder',
			help: 'Kommen zuerst zum Einsatz, der Rest wird mit Zeichen aufgefüllt.',
			type: 'list',
			fields: [{ key: 'image', label: 'Bild', type: 'image' }],
		},
	],
	practice: { rounds: 1, grid: '4x2', images: [] },
	messages: {
		FLIP: { from: 'control', schema: z.number().int().min(0).max(100) },
		/** Wertet die zwei offenen Karten aus. */
		CHECK: { from: 'gamemaster', schema: z.undefined() },
		NEXT_ROUND: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		let columns = Number(settings.grid.split('x')[0]);
		let stopBack = () => {};
		let motifs: Motif[] = [];
		let faces: Face[] = [];
		let cards: Card[] = [];
		let open: number[] = [];
		let last: View['last'] = null;
		let roundsLeft = settings.rounds;

		const toFace = (motif: Motif): Face =>
			'icon' in motif ? motif : { url: ctx.secretAsset(motif.image) };

		function deal() {
			// Die Einstellung kann sich zwischen zwei Runden ändern.
			const [across, down] = settings.grid.split('x').map(Number);
			columns = across;
			const pairs = (across * down) / 2;
			motifs = shuffle<Motif>(settings.images.map(({ image }) => ({ image })))
				.concat(shuffle(MOTIFS).map((icon) => ({ icon })))
				.slice(0, pairs);
			faces = motifs.map(toFace);
			cards = shuffle(motifs.flatMap((_, motif) => [motif, motif])).map((motif) => ({
				motif,
				owner: null,
			}));
			open = [];
			last = null;
		}

		const cleared = () => cards.every((card) => card.owner);

		if (saved) {
			({ cards, motifs, roundsLeft } = saved);
			columns = saved.columns ?? columns;
			faces = motifs.map(toFace);
		} else deal();

		ctx.turn.give();
		// Reden verrät, wo eine Karte liegt.
		ctx.round.open({ mute: 'everyone' });

		function flip(at: number) {
			const card = cards[at];
			if (!card || card.owner || open.includes(at) || open.length === 2) return;
			open.push(at);
			last = null;
			ctx.sound('flip');
		}

		/** Liegen zwei Karten offen, löst der Gamemaster auf. */
		function check() {
			const player = ctx.turn.current();
			if (open.length !== 2 || last || !player) return;

			const [first, second] = open.map((index) => cards[index]);
			if (first.motif !== second.motif) {
				last = 'miss';
				ctx.sound('wrong');
				stopBack = ctx.clock.after(BACK_MS, () => {
					open = [];
					ctx.sound('flip');
					ctx.turn.next();
				});
				return;
			}

			const team = ctx.teams.of(player).id;
			first.owner = second.owner = team;
			open = [];
			last = 'pair';
			ctx.teams.addPoints(team, 1);
			ctx.sound('right');

			if (!cleared()) return;
			roundsLeft -= 1;
			if (roundsLeft <= 0) ctx.finish();
			else ctx.turn.stop();
		}

		return {
			onMessage(type, payload) {
				if (type === 'FLIP') flip(payload as number);
				if (type === 'CHECK') check();
				if (type === 'NEXT_ROUND' && cleared() && roundsLeft > 0) {
					deal();
					ctx.turn.give(ctx.teams.all()[(settings.rounds - roundsLeft) % 2].id);
				}
			},
			view: (): View => ({
				columns,
				cards: cards.map(({ motif, owner }, at) => ({
					// Ein Motiv geht erst beim Aufdecken hinaus.
					face: owner || open.includes(at) ? faces[motif] : null,
					owner,
					open: open.includes(at),
				})),
				roundsLeft,
				finished: cleared(),
				last,
			}),
			save: (): Saved => ({ cards, motifs, roundsLeft, columns }),
			values: () => ({
				cards: value(
					'Karten',
					list(
						object({
							motif: ['Motiv', int(0, motifs.length - 1)],
							owner: ['Gehört', orNone(team)],
						}),
						cards.map((_, at) => `Karte ${at + 1}`),
					),
					() => cards,
					(next) => (cards = next),
					'Die Nummer des Motivs zählt ab 0, in der Reihenfolge der Motive.',
				),
				open: value(
					'Aufgedeckt',
					list(
						bool,
						cards.map((_, at) => `Karte ${at + 1}`),
					),
					() => cards.map((_, at) => open.includes(at)),
					(next) => {
						const shown = next.flatMap((on, at) => (on ? [at] : []));
						if (shown.length > 2) throw new Error('Es sind höchstens zwei Karten offen.');
						stopBack();
						open = shown;
						last = null;
					},
				),
				motifs: value(
					'Motive',
					list(
						text,
						motifs.map((_, at) => `Motiv ${at}`),
					),
					() => motifs.map((motif) => ('icon' in motif ? motif.icon : motif.image)),
					(next) => {
						motifs = next.map((name) =>
							(MOTIFS as readonly string[]).includes(name) ? { icon: name } : { image: name },
						);
						faces = motifs.map(toFace);
					},
					'Name eines mitgelieferten Zeichens oder Kennung eines hochgeladenen Bildes.',
				),
				columns: value(
					'Karten pro Reihe',
					int(1, 12),
					() => columns,
					(next) => (columns = next),
				),
				roundsLeft: value(
					'Runden übrig',
					int(0, 99),
					() => roundsLeft,
					(next) => (roundsLeft = next),
				),
				last: value(
					'Letzter Zug',
					orNone(choice({ pair: 'ein Paar', miss: 'kein Paar' })),
					() => last,
					(next) => (last = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
