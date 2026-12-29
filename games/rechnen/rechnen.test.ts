import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';
import tasks from './server/tasks.json';
import { fits, format, parse, type Op } from './task';

const start = (size: 1 | 2 = 1, settings: Record<string, unknown> = {}) => {
	const table = playtest(game, { size, settings });
	table.gm('NEXT');
	table.set('game', { task: '(9 × 8) × (6 ÷ 3)' });
	return table;
};
/** Rechnet nach und wartet den Trommelwirbel ab. */
const check = (table: ReturnType<typeof start>) => {
	table.gm('CHECK');
	table.advance(1_250);
};
const good: Op[] = ['*', '*', '/'];
const bad: Op[] = ['*', '+', '*'];

describe('Rechnungen', () => {
	it.each([
		['2 + 3 × 4', 14],
		['(2 + 3) × 4', 20],
		['24 : 4 + 4', 10],
		['20 - 8 - 2', 10],
		['12 / 3 * 2', 8],
		['(9x8)*(6÷3)', 144],
		['20 − (3 + 4 × 2)', 9],
	])('%s ergibt %i', (text, target) => expect(parse(text).target).toBe(target));

	it.each(['', '5', '5 +', '5 + + 3', '(5 + 3', '5) + 3', '(5) + 3', '7 / 2', '4 / 0', '5 + a'])(
		'lehnt «%s» ab',
		(text) => expect(() => parse(text)).toThrow(),
	);

	it('nimmt jede Lösung, die aufgeht', () => {
		const task = parse('2 + 2');
		expect(fits(task, ['*'])).toBe(true);
		expect(fits(task, ['-'])).toBe(false);
		expect(fits(parse('7 × 3 ÷ 3'), ['/', '*'])).toBe(true);
	});

	it('gehen in der mitgelieferten Liste alle auf', () => {
		for (const { task } of tasks) expect(format(parse(task), parse(task).solution)).toBe(task);
	});
});

describe('Rechnen', () => {
	it('gibt für die richtige Rechnung einen Punkt, aber erst beim Nachrechnen', () => {
		const table = start();
		table.send(table.a, 'FILL', good);
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({
			step: 'buzzed',
			answer: good,
			result: null,
			right: false,
			solution: null,
		});
		expect(table.master()).toMatchObject({ result: 144, right: true });
		table.gm('CHECK');
		expect(table.stage()).toMatchObject({ step: 'checking', result: null, right: false });
		expect(table.points()).toEqual([0, 0]);
		table.advance(1_250);
		expect(table.stage()).toMatchObject({ step: 'solved', result: 144, right: true });
		expect(table.points()).toEqual([1, 0]);
	});

	it('gibt bei einer falschen den anderen den Punkt', () => {
		const table = start();
		table.send(table.a, 'FILL', bad);
		table.buzz(table.a);
		check(table);
		expect(table.stage()).toMatchObject({ result: 90, right: false, winner: table.cyan });
		expect(table.points()).toEqual([0, 1]);
	});

	it('lässt nur buzzern, wer alle Zeichen eingesetzt hat', () => {
		const table = start();
		table.send(table.a, 'FILL', ['*', null, '/']);
		table.send(table.b, 'FILL', good);
		// Der unfertige Buzz kommt zuerst und nimmt dem anderen nichts weg.
		table.show.buzz(table.a);
		table.buzz(table.b);
		expect(table.stage().answering).toBe(table.b);
		expect(table.sounds.filter((name) => name === 'buzz')).toHaveLength(1);
	});

	it('verrät vor dem Buzz weder Entwürfe noch die Lösung', () => {
		const table = start(2);
		table.send(table.a, 'FILL', good);
		for (const view of [table.stage(), ...[table.b, table.c, table.d].map(table.player)]) {
			expect(view).toMatchObject({ mine: [null, null, null], drafts: null, solution: null });
			expect(view.answer).toBeNull();
		}
		expect(table.player(table.a).mine).toEqual(good);
		expect(table.master().drafts).toEqual([{ player: table.a, ops: good }]);
	});

	it('nimmt nach dem Buzz nichts mehr an, und Unsinn gar nicht', () => {
		const table = start();
		for (const junk of [['*'], ['%', '*', '/'], 'viel', null]) table.send(table.a, 'FILL', junk);
		expect(table.player(table.a).mine).toEqual([null, null, null]);
		table.send(table.a, 'FILL', bad);
		table.buzz(table.a);
		table.send(table.a, 'FILL', good);
		expect(table.stage().answer).toEqual(bad);
	});

	it('wartet nach Ablauf der Zeit auf den Gamemaster', () => {
		const table = start();
		table.advance(60_000);
		expect(table.stage()).toMatchObject({ step: 'closed', solution: null });
		table.gm('SKIP');
		expect(table.stage()).toMatchObject({ step: 'solved', solution: good, winner: null });
		expect(table.points()).toEqual([0, 0]);
	});

	it('hält die Zeit nach dem Buzz an', () => {
		const table = start();
		table.send(table.a, 'FILL', good);
		table.buzz(table.a);
		table.advance(120_000);
		expect(table.stage().step).toBe('buzzed');
	});

	it('teilt nicht durch null', () => {
		const table = start();
		table.set('game', { task: '4 + 0' });
		table.send(table.a, 'FILL', ['/']);
		table.buzz(table.a);
		check(table);
		expect(table.stage()).toMatchObject({ result: null, right: false });
		expect(table.points()).toEqual([0, 1]);
	});

	it('nimmt nur die eingetragenen Rechnungen, der Reihe nach', () => {
		const own = ['1 + 2', '(3 + 4) × 5', '20 − 6 ÷ 2'];
		const table = playtest(game, { settings: { tasks: own.map((task) => ({ task })) } });
		const seen: string[] = [];
		for (let i = 0; i < own.length; i++) {
			table.gm('NEXT');
			const { task, solution } = table.master();
			seen.push(format(task, solution));
			table.gm('SKIP');
		}
		expect(seen).toEqual(own);
		expect(table.stage().left).toBe(0);
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: null });
	});

	it('startet nicht mit einer Rechnung, die nicht aufgeht', () => {
		const tasks = [{ task: '1 + 2' }, { task: '7 ÷ 2' }];
		expect(() => playtest(game, { settings: { tasks } })).toThrow(
			/Rechnung 2, «7 ÷ 2»: .*ganze Zahl/,
		);
	});

	it('endet mit genug Punkten', () => {
		const table = playtest(game, { settings: { toWin: 2 } });
		for (let i = 0; i < 2; i++) {
			table.gm('NEXT');
			table.send(table.b, 'FILL', table.master().solution);
			table.buzz(table.b);
			check(table);
		}
		expect(table.over()).toEqual({ winner: table.cyan });
	});

	it('zeigt im Bild, wie viele Punkte zum Sieg nötig sind', () => {
		const table = start(1, { toWin: 4 });
		expect(table.full('stage').game!.goal).toBe(4);
		table.set('settings', { toWin: 2 });
		expect(table.full('stage').game!.goal).toBe(2);
	});

	it('wiederholt eine Rechnung ohne deren Punkte', () => {
		const table = start();
		table.send(table.a, 'FILL', good);
		table.buzz(table.a);
		check(table);
		table.show.desk({ do: 'repeatRound' });
		expect(table.points()).toEqual([0, 0]);
		expect(table.stage()).toMatchObject({ step: 'open', number: 1, answering: null });
	});
});
