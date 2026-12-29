import type { PlayerId, ServerGame } from 'gameshow-sdk';
import { z } from 'zod';

interface Question {
	question: string;
	answer: string;
}
interface Settings {
	toWin: number;
	questions: Question[];
}
export interface View {
	question: string | null;
	answering: PlayerId | null;
	answer: string | null;
	open: boolean;
	left: number;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	// Daraus baut die App das Formular beim Gamemaster.
	settings: [
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 3, min: 1, max: 20 },
		{
			key: 'questions',
			label: 'Fragen',
			type: 'list',
			min: 1,
			default: [{ question: 'Wie heisst die Hauptstadt der Schweiz?', answer: 'Bern' }],
			fields: [
				{ key: 'question', label: 'Frage', type: 'text' },
				{ key: 'answer', label: 'Antwort', type: 'text' },
			],
		},
	],
	// Wer welche Nachricht schicken darf, prüft die App.
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
	},

	create(ctx, { toWin }) {
		let current: Question | undefined;
		let answering: PlayerId | null = null;
		let open = false;

		const listen = () => {
			answering = null;
			ctx.buzzer.open((player) => (answering = player));
			ctx.buzzer.revealed();
		};
		const next = () => {
			current = ctx.draw<Question>('questions');
			if (!current) return ctx.finish();
			open = true;
			ctx.round.open({ mute: 'opponents' });
			listen();
		};

		return {
			onMessage(type, payload) {
				if (type === 'NEXT' && !open) next();
				if (type === 'JUDGE' && answering) {
					if (!payload) {
						ctx.sound('wrong');
						return listen();
					}
					const team = ctx.teams.of(answering).id;
					open = false;
					ctx.sound('right');
					ctx.buzzer.close();
					ctx.round.close([answering]);
					ctx.teams.addPoints(team, 1);
					if (ctx.teams.points(team) >= toWin) ctx.finish(team);
				}
			},
			repeat: next,
			// Der einzige Weg zu den Spielern: Was hier nicht steht, erfahren sie nie.
			view: ({ role }): View => ({
				question: current?.question ?? null,
				answering,
				answer: !open || role === 'gamemaster' ? (current?.answer ?? null) : null,
				open,
				left: ctx.remaining('questions'),
			}),
		};
	},
} satisfies ServerGame<Settings>;
