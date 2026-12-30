import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import game from './server';
import { parse, problems } from './story';

const text =
	'Es regnet stark. {Zwei plus zwei ist vier, aber was ist zwei mal drei? | 6 | Nicht vier.} Dann scheint die Sonne. {Wie heisst der Fluss in Bern? | Aare}';
const start = () => {
	const table = playtest(game, { settings: { speed: 1, stories: [{ title: 'Wetter', text }] } });
	table.gm('NEXT');
	return table;
};

describe('Fangfragen', () => {
	it('zerlegt den Text und findet Fehler darin', () => {
		expect(parse(text)[0]).toEqual({
			lead: 'Es regnet stark.',
			question: 'Zwei plus zwei ist vier, aber was ist zwei mal drei?',
			answer: '6',
			trap: 'Nicht vier.',
		});
		expect(problems(text)).toEqual([]);
		expect(problems('Nur Text')).toHaveLength(1);
		expect(problems('{Frage ohne Lösung}')).toHaveLength(1);
		expect(problems('{Frage | Lösung')).toHaveLength(1);
	});

	it('zeigt nur, was schon vorgelesen ist, und lässt erst in der Frage buzzern', () => {
		const table = start();
		table.advance(3_000);
		expect(table.stage()).toMatchObject({ lead: 'Es regnet stark.', question: '', answer: null });
		table.buzz(table.a);
		expect(table.stage().step).toBe('open');
		table.advance(2_000);
		expect(table.stage().question).toBe('Zwei plus');
		expect(JSON.stringify(table.stage())).not.toContain('drei');
	});

	it('hält beim Buzz an und zeigt Frage, Lösung und Falle einzeln', () => {
		const table = start();
		table.advance(5_000);
		table.buzz(table.a);
		table.advance(60_000);
		expect(table.stage().question).toBe('Zwei plus');
		table.gm('JUDGE', false);
		expect(table.master().parts).toEqual(['Ganze Frage', 'Lösung', 'Falle']);
		table.gm('SHOW', 0);
		expect(table.stage()).toMatchObject({ complete: true, answer: null });
		table.gm('SHOW', 1);
		expect(table.stage()).toMatchObject({ answer: '6', trap: null });
		table.gm('SHOW', 2);
		table.gm('RESULT');
		expect(table.points()).toEqual([0, 1]);
	});

	it('liest danach in derselben Geschichte weiter', () => {
		const table = start();
		table.advance(60_000);
		table.gm('CLOSE');
		expect(table.master().parts).toEqual(['Lösung', 'Falle']);
		table.gm('SHOW');
		table.gm('NEXT');
		expect(table.master().script.lead).toBe('Dann scheint die Sonne.');
		table.restart();
		table.gm('NEXT');
		expect(table.master().script.lead).toBe('Dann scheint die Sonne.');
		table.advance(60_000);
		table.gm('CLOSE');
		table.gm('SHOW');
		table.gm('NEXT');
		expect(table.over()).toEqual({ winner: null });
	});
});
