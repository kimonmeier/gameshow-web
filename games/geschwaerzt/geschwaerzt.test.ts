import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game, { split } from './server';

const start = (rounds = 2, size: 1 | 2 = 2) => {
	const table = playtest(game, {
		size,
		settings: {
			rounds,
			questions: [
				{ question: 'Welcher Planet ist der Sonne am nächsten?', answer: 'Merkur' },
				{ question: 'Wie heisst das Baby vom Schaf?', answer: 'Lamm' },
			],
		},
	});
	table.gm('NEXT');
	return table;
};

describe('Geschwärzt', () => {
	it('trennt Satzzeichen vom Wort', () => {
		expect(split('Wer, du?')).toEqual([
			{ text: 'Wer', tail: ',' },
			{ text: 'du', tail: '?' },
		]);
	});

	it('zeigt Frage und Antwort beim Schwärzen nur dem eigenen Team', () => {
		const table = start();
		expect(table.player(table.c).secret.answer).toBe('Merkur');
		for (const view of [table.stage(), table.player(table.b), table.player(table.d)])
			expect(JSON.stringify(view)).not.toMatch(/Merkur|Planet|nächsten/);
		table.send(table.b, 'MARK', 1);
		expect(table.master().secret.marked).toEqual([]);
	});

	it('schwärzt höchstens drei Wörter und verrät sie auch danach nicht', () => {
		const table = start();
		table.send(table.a, 'DONE');
		expect(table.stage().step).toBe('redact');
		for (const at of [1, 4, 6]) table.send(at === 4 ? table.c : table.a, 'MARK', at);
		table.send(table.a, 'MARK', 0);
		expect(table.master().secret.marked).toEqual([1, 4, 6]);
		table.send(table.a, 'MARK', 6);
		table.send(table.c, 'DONE');
		table.gm('ASK');
		expect(table.stage()).toMatchObject({ step: 'ask', count: 2 });
		expect(table.stage().words[1]).toEqual({ text: null, tail: '' });
		expect(JSON.stringify([table.stage(), table.player(table.b)])).not.toMatch(/Planet|Sonne/);
	});

	it('gibt die Punkte erst mit dem Ergebnis, bei richtig der Gegenseite', () => {
		const table = start();
		for (const at of [1, 4]) table.send(table.a, 'MARK', at);
		table.send(table.a, 'DONE');
		table.gm('ASK');
		table.gm('JUDGE', false);
		expect(table.stage().verdict).toBeNull();
		table.gm('JUDGE', true);
		table.gm('UNCOVER', 4);
		expect(table.stage().words[4].text).toBe('Sonne');
		expect(table.stage().words[1].text).toBeNull();
		expect(table.points()).toEqual([0, 0]);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 2]);
		table.gm('ANSWER');
		expect(table.stage().answer).toBe('Merkur');
	});

	it('gibt den Schwärzern mehr, je weniger sie schwärzen, und tauscht die Seiten', () => {
		const table = start(2, 1);
		table.advance(61_000);
		expect(table.stage().step).toBe('ready');
		table.gm('ASK');
		expect(table.stage().step).toBe('ready');
		table.gm('CHANGE', 1);
		table.gm('ASK');
		table.advance(31_000);
		expect(table.stage()).toMatchObject({ step: 'ask', late: true });
		table.gm('JUDGE', false);
		table.gm('RESULT');
		expect(table.points()).toEqual([3, 0]);
		table.gm('NEXT');
		expect(table.stage().redactors).toBe(table.cyan);
		table.send(table.b, 'MARK', 0);
		table.send(table.b, 'DONE');
		table.gm('ASK');
		table.gm('JUDGE', true);
		table.gm('RESULT');
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: table.violett });
	});
});
