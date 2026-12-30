import type { GameContext, MessageRule, PlayerId, TeamId } from 'gameshow-sdk';
import type { Field } from 'gameshow-sdk/settings';
import {
	bool,
	choice,
	int,
	orNone,
	player,
	setValue,
	team,
	value,
	type Value,
} from 'gameshow-sdk/values';
import { z } from 'zod';

/**
 * Ablauf für alle Spiele, in denen jemand buzzert und laut antwortet. Nach dem Urteil
 * läuft nichts von selbst: Der Gamemaster zeigt jeden Teil der Lösung und das Ergebnis
 * einzeln und in seiner Reihenfolge.
 */
export type QuizStep = 'waiting' | 'open' | 'closed' | 'buzzed' | 'judged' | 'solved';

export interface QuizSettings {
	toWin: number;
	answerSeconds: number;
	wrongGivesPoint: boolean;
}
export interface QuizView {
	number: number;
	step: QuizStep;
	answering: PlayerId | null;
	/** Die Zeit zum Antworten ist abgelaufen. */
	late: boolean;
	/** Das Urteil des Gamemasters. Bis er das Ergebnis zeigt, kennt nur er es. */
	right: boolean | null;
	/** Das Ergebnis ist gezeigt, samt Ton und Punkt. */
	result: boolean;
	/** Welche Teile der Lösung schon zu sehen sind. */
	shown: number[];
	/** Alle Teile der Lösung, nur für den Gamemaster. */
	parts: string[];
	/** Zählt die Trommelwirbel, damit das Bild mitzittert. */
	drums: number;
	/** Wer den Punkt bekommen hat. */
	winner: TeamId | null;
	/** Nach einer falschen Antwort darf weiter geraten werden. */
	canResume: boolean;
	toWin: number;
	left: number;
}
export interface QuizSaved {
	number: number;
}

interface Hooks {
	/** Zieht die nächste Aufgabe und zeigt sie. `false`: Es gibt keine mehr. */
	begin(): boolean;
	/** Die Teile der Lösung, wie sie am Pult auf den Knöpfen stehen. */
	parts(): string[];
	/** Wie viele Aufgaben noch kommen. */
	left(): number;
	/** Hält an, was gerade läuft: Jemand hat gebuzzert, oder die Zeit ist um. */
	halt?(): void;
	/**
	 * Direkt nach dem Buzz. Gibt das Spiel ein Urteil zurück, muss niemand antworten,
	 * der Gamemaster kann es aber noch ändern.
	 */
	buzz?(player: PlayerId): boolean | void;
	/** Ein Teil der Lösung ist jetzt zu sehen. */
	show?(part: number): void;
	/** Nach einer falschen Antwort geht dieselbe Aufgabe weiter. */
	resume?(): void;
	/** Punkte für die Person und für die Gegenseite, sonst je einer. */
	points?: { right: number; wrong: number };
	/** Das Spiel gibt den Buzzer selbst frei, mit `arm()`. */
	holdBuzzer?: boolean;
	/** Wessen Ton die Spieler nicht hören. */
	mute?: 'opponents' | 'everyone';
}

export const quizFields = (toWin: number, extra: Field[] = []): Field[] => [
	{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: toWin, min: 1, max: 20 },
	{
		key: 'answerSeconds',
		label: 'Zeit zum Antworten',
		type: 'number',
		unit: 's',
		default: 5,
		min: 2,
		max: 120,
	},
	...extra,
	{
		key: 'wrongGivesPoint',
		label: 'Bei «Falsch» punktet die Gegenseite',
		type: 'boolean',
		default: true,
	},
];

export const quizMessages = {
	/** Nächste Aufgabe. */
	NEXT: { from: 'gamemaster', schema: z.undefined() },
	/** Beendet das Raten ohne Buzz. */
	CLOSE: { from: 'gamemaster', schema: z.undefined() },
	JUDGE: { from: 'gamemaster', schema: z.boolean() },
	/** Trommelwirbel. */
	DRUM: { from: 'gamemaster', schema: z.undefined() },
	/** Zeigt einen Teil der Lösung, ohne Angabe alle. */
	SHOW: { from: 'gamemaster', schema: z.number().int().min(0).optional() },
	/** Richtig oder falsch: Ton, Rand und Punkt. */
	RESULT: { from: 'gamemaster', schema: z.undefined() },
	/** Nach einer falschen Antwort weiterraten. */
	RESUME: { from: 'gamemaster', schema: z.undefined() },
} satisfies Record<string, MessageRule>;

export function createQuiz(
	ctx: GameContext,
	settings: QuizSettings,
	hooks: Hooks,
	saved?: QuizSaved,
) {
	const reward = hooks.points ?? { right: 1, wrong: 1 };
	const shown = new Set<number>();
	let number = saved?.number ?? 0;
	let step: QuizStep = 'waiting';
	let answering: PlayerId | null = null;
	let late = false;
	let right: boolean | null = null;
	let result = false;
	let winner: TeamId | null = null;
	let drums = 0;
	let stop = () => {};

	const leader = () => ctx.teams.all().find(({ id }) => ctx.teams.points(id) >= settings.toWin);
	const canResume = () =>
		!!hooks.resume && step === 'judged' && result && right === false && !shown.size && !leader();

	function clear() {
		stop();
		answering = null;
		late = false;
		right = null;
		result = false;
		winner = null;
	}
	/** Gibt den Buzzer frei. */
	function arm() {
		ctx.buzzer.open((buzzed) => {
			hooks.halt?.();
			answering = buzzed;
			const verdict = hooks.buzz?.(buzzed);
			if (typeof verdict === 'boolean') return judge(verdict);
			step = 'buzzed';
			stop = ctx.clock.countdown(settings.answerSeconds * 1000, () => (late = true));
		});
		ctx.buzzer.revealed();
	}
	function next() {
		clear();
		shown.clear();
		if (!hooks.begin()) return ctx.finish();
		number += 1;
		step = 'open';
		ctx.sound('question');
		ctx.round.open({ mute: hooks.mute ?? 'opponents' });
		if (!hooks.holdBuzzer) arm();
	}
	function close() {
		hooks.halt?.();
		step = 'closed';
		ctx.buzzer.close();
		ctx.round.close();
	}
	function judge(verdict: boolean) {
		stop();
		right = verdict;
		if (step !== 'judged') ctx.round.close(verdict && answering ? [answering] : []);
		step = 'judged';
	}
	/** Alles gezeigt? Erst dann endet die Aufgabe, und vielleicht das Spiel. */
	function settle() {
		if (step === 'judged' && !result) return;
		if (hooks.parts().some((_, part) => !shown.has(part))) return;
		step = 'solved';
		const first = leader();
		if (first) ctx.finish(first.id);
	}
	function show(part?: number) {
		const parts = hooks.parts();
		const fresh = parts.map((_, at) => at).filter((at) => !shown.has(at));
		const now = part === undefined ? fresh : fresh.filter((at) => at === part);
		if (!now.length) return;
		for (const at of now) {
			shown.add(at);
			hooks.show?.(at);
		}
		ctx.sound('reveal');
		settle();
	}
	function reveal() {
		result = true;
		const own = ctx.teams.of(answering!).id;
		ctx.sound(right ? 'right' : 'wrong');
		winner = right ? own : settings.wrongGivesPoint ? ctx.teams.other(own).id : null;
		if (winner) ctx.teams.addPoints(winner, right ? reward.right : reward.wrong);
		settle();
	}
	/** Der Buzz galt einer Zwischenfrage: Das Raten geht weiter, der Buzzer bleibt noch zu. */
	function release() {
		clear();
		step = 'open';
	}
	function resume() {
		clear();
		step = 'open';
		ctx.round.open({ mute: hooks.mute ?? 'opponents' });
		hooks.resume!();
		if (!hooks.holdBuzzer) arm();
	}

	return {
		arm,
		close,
		release,
		get step() {
			return step;
		},
		has: (part: number) => shown.has(part),
		/** Gibt `true` zurück, wenn die Nachricht zum Ablauf gehört. */
		onMessage(type: string, payload: unknown): boolean {
			const revealing = step === 'judged' || step === 'closed';
			if (type === 'NEXT' && (step === 'waiting' || step === 'solved')) next();
			else if (type === 'CLOSE' && step === 'open') close();
			else if (type === 'JUDGE' && (step === 'buzzed' || (step === 'judged' && !result))) {
				judge(payload as boolean);
			} else if (type === 'DRUM' && revealing) {
				drums += 1;
				ctx.sound('suspense');
			} else if (type === 'SHOW' && revealing) show(payload as number | undefined);
			else if (type === 'RESULT' && step === 'judged' && !result) reveal();
			else if (type === 'RESUME' && canResume()) resume();
			else return false;
			return true;
		},
		repeat() {
			number = Math.max(number - 1, 0);
			next();
		},
		view: (master: boolean): QuizView => ({
			number,
			step,
			answering,
			late,
			right: master || result ? right : null,
			result,
			shown: [...shown].sort((a, b) => a - b),
			parts: master ? hooks.parts() : [],
			drums,
			winner,
			canResume: canResume(),
			toWin: settings.toWin,
			left: hooks.left(),
		}),
		// Eine angefangene Aufgabe wird nach einem Neustart ersetzt.
		save: (): QuizSaved => ({
			number: step === 'waiting' || step === 'solved' ? number : number - 1,
		}),
		values: (): Record<string, Value> => ({
			number: value(
				'Nummer der Aufgabe',
				int(),
				() => number,
				(next) => (number = next),
			),
			step: value(
				'Abschnitt',
				choice({
					waiting: 'noch nichts gestellt',
					open: 'es wird geraten',
					closed: 'niemand hat gebuzzert',
					buzzed: 'jemand antwortet',
					judged: 'wird aufgelöst',
					solved: 'aufgelöst',
				}),
				() => step,
				(next: QuizStep) => (step = next),
			),
			answering: value(
				'Antwortet gerade',
				orNone(player),
				() => answering,
				(next) => (answering = next),
			),
			late: value(
				'Zeit zum Antworten ist um',
				bool,
				() => late,
				(next) => (late = next),
			),
			right: value(
				'Antwort war richtig',
				orNone(bool),
				() => right,
				(next) => (right = next),
			),
			result: value(
				'Ergebnis ist gezeigt',
				bool,
				() => result,
				(next) => (result = next),
			),
			shown: setValue('Gezeigte Teile der Lösung', int(0, 99), shown, 'Gezählt ab 0'),
			winner: value(
				'Punkt für',
				orNone(team),
				() => winner,
				(next) => (winner = next),
			),
		}),
	};
}

/** Wiederholt etwas im Takt, bis es `false` zurückgibt oder jemand anhält. */
export function every(ctx: GameContext, ms: number, run: () => boolean | void): () => void {
	let stop = () => {};
	const wait = () => {
		stop = ctx.clock.after(ms, () => {
			if (run() !== false) wait();
		});
	};
	wait();
	return () => stop();
}
