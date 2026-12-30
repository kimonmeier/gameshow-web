import type { ServerGame } from 'gameshow-sdk';
import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { createQuiz, quizFields, quizMessages, type QuizSettings } from './quiz';

const quiz = (extra: Partial<Parameters<typeof createQuiz>[2]> = {}) =>
	({
		apiVersion: 1,
		teamSizes: [1, 2],
		settings: quizFields(2),
		messages: quizMessages,
		create(ctx, settings: QuizSettings, saved) {
			let left = 3;
			const flow = createQuiz(
				ctx,
				settings,
				{ begin: () => left-- > 0, parts: () => ['Bild', 'Name'], left: () => left, ...extra },
				saved,
			);
			return { ...flow, view: ({ role }) => flow.view(role === 'gamemaster') };
		},
	}) satisfies ServerGame;
const start = (extra = {}, settings = {}) => {
	const table = playtest(quiz(extra), { settings });
	table.gm('NEXT');
	return table;
};

describe('Buzzer-Runde', () => {
	it('verrät das Urteil erst mit dem Ergebnis und löst in freier Reihenfolge auf', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('JUDGE', true);
		expect(table.stage()).toMatchObject({ step: 'judged', right: null, result: false, parts: [] });
		expect(table.master()).toMatchObject({ right: true, parts: ['Bild', 'Name'] });
		expect(table.points()).toEqual([0, 0]);

		table.gm('SHOW', 1);
		expect(table.stage()).toMatchObject({ shown: [1], right: null });
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 0]);
		expect(table.stage()).toMatchObject({ step: 'judged', right: true, winner: table.violett });
		table.gm('NEXT');
		expect(table.stage().number).toBe(1);
		table.gm('SHOW');
		expect(table.stage()).toMatchObject({ step: 'solved', shown: [0, 1] });
	});

	it('lässt nichts von selbst weiterlaufen', () => {
		const table = start();
		table.advance(600_000);
		expect(table.stage().step).toBe('open');
		table.buzz(table.b);
		table.advance(600_000);
		expect(table.stage()).toMatchObject({ step: 'buzzed', late: true });
		table.gm('JUDGE', false);
		table.advance(600_000);
		expect(table.points()).toEqual([0, 0]);
	});

	it('lässt das Urteil ändern, bis das Ergebnis zu sehen ist', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.gm('JUDGE', true);
		table.gm('RESULT');
		table.gm('JUDGE', false);
		table.gm('RESULT');
		expect(table.points()).toEqual([1, 0]);
	});

	it('endet erst, wenn der Gamemaster alles gezeigt hat', () => {
		const table = start({}, { toWin: 1 });
		table.buzz(table.a);
		table.gm('JUDGE', true);
		table.gm('RESULT');
		expect(table.over()).toBeNull();
		table.gm('SHOW');
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('löst ohne Buzz ohne Punkt auf', () => {
		const table = start();
		table.gm('CLOSE');
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({ step: 'closed', answering: null });
		table.gm('DRUM');
		table.gm('RESULT');
		table.gm('SHOW');
		expect(table.stage()).toMatchObject({ step: 'solved', result: false, drums: 1 });
		expect(table.points()).toEqual([0, 0]);
	});

	it('geht nach einer falschen Antwort weiter, wenn das Spiel es vorsieht', () => {
		const table = start({ resume: () => {} });
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.gm('RESUME');
		expect(table.stage().step).toBe('judged');
		table.gm('RESULT');
		table.gm('RESUME');
		expect(table.stage()).toMatchObject({ step: 'open', answering: null, number: 1 });
		table.buzz(table.a);
		table.gm('JUDGE', false);
		table.gm('RESULT');
		// Der letzte Punkt ist gefallen, jetzt wird aufgelöst.
		expect(table.stage().canResume).toBe(false);
	});

	it('nimmt ein Urteil des Spiels an', () => {
		const table = start({ buzz: () => true });
		table.buzz(table.b);
		expect(table.master()).toMatchObject({ step: 'judged', right: true });
		expect(table.stage().right).toBeNull();
	});

	it('hört auf, wenn keine Aufgaben mehr da sind', () => {
		const table = start();
		for (let i = 0; i < 3; i++) {
			table.gm('CLOSE');
			table.gm('SHOW');
			table.gm('NEXT');
		}
		expect(table.over()).toEqual({ winner: null });
	});
});
