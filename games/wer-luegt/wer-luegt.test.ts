import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';

const start = (settings = {}) => {
	const table = playtest(game, { settings });
	table.gm('NEXT');
	return table;
};

describe('Wer lügt?', () => {
	it('zeigt die Antworten im Takt, sobald der Gamemaster startet', () => {
		const table = start();
		table.advance(60_000);
		table.buzz(table.a);
		expect(table.stage()).toMatchObject({ answers: [], step: 'open' });
		table.gm('START');
		expect(table.stage().answers).toHaveLength(1);
		table.advance(2_000);
		expect(table.stage().answers).toHaveLength(2);
		table.advance(60_000);
		expect(table.stage().answers).toEqual(table.master().plan);
	});

	it('verrät weder Lüge noch Reihenfolge', () => {
		const table = start();
		table.gm('START');
		expect(table.stage()).toMatchObject({ lie: null, why: null, plan: [] });
		expect(table.master().lie).toBeGreaterThan(0);
	});

	it('gibt recht, sobald die Lüge zu sehen war', () => {
		const table = start();
		table.gm('START');
		const { lie, plan } = table.master();
		table.advance(lie * 2_000);
		table.buzz(table.b);
		expect(table.master()).toMatchObject({ step: 'judged', right: true });
		table.gm('SHOW', 0);
		expect(table.stage()).toMatchObject({ lie, why: null });
		expect(table.stage().answers).toEqual(plan.slice(0, lie + 1));
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
	});

	it('straft zu frühes Buzzern und zeigt die Lüge trotzdem', () => {
		const table = start();
		table.gm('START');
		table.buzz(table.a);
		table.advance(20_000);
		expect(table.stage().answers).toHaveLength(1);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
		table.gm('SHOW');
		const { answers, lie, plan } = table.stage();
		expect(answers[lie]).toBe(table.master().plan[lie]);
		expect(plan).toEqual([]);
	});

	it('verlangt mindestens zwei wahre Antworten', () => {
		const round = { statement: 'Ich bin gross', truths: 'Elefant;', lie: 'Maus', why: '' };
		expect(game.check({ rounds: [round] } as any)).toHaveLength(1);
	});
});
