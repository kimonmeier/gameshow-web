import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';
import { parse } from './term';

const start = () => {
	const table = playtest(game, { size: 2 });
	table.gm('NEXT');
	table.gm('ASK');
	return table;
};
type Table = ReturnType<typeof start>;
const solve = (table: Table) => {
	for (const step of ['TELL', 'ANSWER', 'HINT']) table.gm(step);
};

describe('Hinweis-Quiz', () => {
	it('liest Hinweise mit genau vier Teilen', () => {
		expect(parse('Fluss | Seine | Was ist 1 + 1? | 2')).toEqual({
			label: 'Fluss',
			text: 'Seine',
			question: 'Was ist 1 + 1?',
			answer: '2',
		});
		expect(parse('Fluss | Seine | Was ist 1 + 1?')).toBeNull();
	});

	it('gibt den Hinweis bei richtiger Antwort nur dem eigenen Team', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('ANSWERED', true);
		expect(table.stage()).toMatchObject({ step: 'open', correct: null, answer: null });
		solve(table);
		const { text } = table.master().hints[0];
		expect(table.player(table.a).hints[0]).toMatchObject({ text, owner: table.violett });
		expect(table.player(table.b).hints[0]).toMatchObject({ text: null, owner: table.violett });
		expect(table.stage().hints[0].text).toBe(text);
		expect(table.stage().hints[1].text).toBeNull();
		expect(table.points()).toEqual([0, 0]);
	});

	it('gibt ihn bei falscher Antwort den anderen, und allen, wenn es niemand weiss', () => {
		const table = start();
		table.buzz(table.a);
		table.gm('ANSWERED', false);
		solve(table);
		expect(table.stage().hints[0].owner).toBe(table.cyan);
		table.gm('ASK');
		table.gm('NOBODY');
		solve(table);
		expect(table.player(table.a).hints[1].text).toBe(table.master().hints[1].text);
		expect(table.player(table.b).hints[1].text).toBe(table.master().hints[1].text);
	});

	it('lässt den Begriff auch zwischen zwei Fragen lösen', () => {
		const table = start();
		table.gm('NOBODY');
		table.buzz(table.b);
		expect(table.stage().step).toBe('open');
		solve(table);
		table.buzz(table.b);
		table.gm('ANSWERED', true);
		expect(table.stage().step).toBe('buzzed');
		table.gm('JUDGE', true);
		expect(table.stage().question).toBeNull();
		table.gm('SHOW', 1);
		expect(table.stage().term).toBe(table.master().term);
		expect(table.stage().hints[5].text).toBeNull();
		table.gm('SHOW', 0);
		expect(table.player(table.a).hints[5].text).toBe(table.master().hints[5].text);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
	});

	it('zeigt Notizen auf der Bühne, aber nie der Gegenseite', () => {
		const table = start();
		table.send(table.a, 'NOTE', 'sicher Neuseeland');
		expect(table.stage().notes[table.violett]).toBe('sicher Neuseeland');
		expect(JSON.stringify(table.player(table.b))).not.toContain('sicher');
	});
});
