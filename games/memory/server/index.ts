import { randomInt } from 'node:crypto';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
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

/** So lange bleiben zwei verschiedene Karten sichtbar. */
const LOOK_MS = 2_000;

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
	messages: {
		FLIP: { from: 'control', schema: z.number().int().min(0).max(100) },
		NEXT_ROUND: { from: 'gamemaster', schema: z.undefined() },
	},

	create(ctx, settings, saved?: Saved) {
		const [columns, rows] = settings.grid.split('x').map(Number);
		let motifs: Motif[] = [];
		let faces: Face[] = [];
		let cards: Card[] = [];
		let open: number[] = [];
		let last: View['last'] = null;
		let roundsLeft = settings.rounds;

		const toFace = (motif: Motif): Face =>
			'icon' in motif ? motif : { url: ctx.secretAsset(motif.image) };

		function deal() {
			const pairs = (columns * rows) / 2;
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
			faces = motifs.map(toFace);
		} else deal();

		ctx.turn.give();
		// Reden verrät, wo eine Karte liegt.
		ctx.round.open({ mute: 'everyone' });

		function flip(at: number, player: PlayerId) {
			const card = cards[at];
			if (!card || card.owner || open.includes(at) || open.length === 2) return;

			open.push(at);
			last = null;
			if (open.length === 1) return;

			const [first, second] = open.map((index) => cards[index]);
			if (first.motif !== second.motif) {
				last = 'miss';
				ctx.clock.after(LOOK_MS, () => {
					open = [];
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
			if (roundsLeft === 0) ctx.finish();
			else ctx.turn.stop();
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'FLIP' && player) flip(payload as number, player);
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
			save: (): Saved => ({ cards, motifs, roundsLeft }),
		};
	},
} satisfies ServerGame<Settings>;
