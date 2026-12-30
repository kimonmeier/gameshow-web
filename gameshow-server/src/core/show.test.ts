import type { ServerGame } from 'gameshow-sdk';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { playtest } from '../testing';
import { inOrder, tooFast } from './buzzer';
import { light } from './fair-play';
import { LOBBY_GRACE_MS } from './show';

/** Kleinstes Spiel mit allem, was der Vertrag bietet. */
const quiz: ServerGame = {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [{ key: 'words', label: 'Wörter', type: 'list', fields: [], default: [{}] }],
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		JUDGE: { from: 'gamemaster', schema: z.boolean() },
		SAY: { from: 'player', schema: z.string() },
		MOVE: { from: 'control', schema: z.undefined() },
		CRASH: { from: 'player', schema: z.undefined() },
		LATER: { from: 'player', schema: z.undefined() },
		END: { from: 'gamemaster', schema: z.undefined() },
	},
	create(ctx) {
		let who: string | null = null;
		const said: string[] = [];
		ctx.turn.give();
		const next = () => {
			who = null;
			ctx.round.open({ mute: 'opponents' });
			ctx.buzzer.open((player) => (who = player));
			ctx.buzzer.revealed();
			ctx.clock.countdown(10_000, () => ctx.round.close());
		};
		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT') next();
				if (type === 'SAY') said.push(payload as string);
				if (type === 'MOVE') ctx.turn.next();
				if (type === 'CRASH') throw new Error('Absicht');
				if (type === 'LATER')
					ctx.clock.after(1_000, () => {
						throw new Error('Später');
					});
				if (type === 'JUDGE' && who) {
					ctx.round.close(payload ? [who as any] : []);
					if (payload) ctx.teams.addPoints(ctx.teams.of(who as any).id, 1);
				}
				if (type === 'END') {
					ctx.finish();
					ctx.teams.addPoints(ctx.teams.all()[0].id, 99);
				}
			},
			repeat: next,
			view: () => ({ who, said }),
		};
	},
};
const start = (size: 1 | 2 = 1) => playtest(quiz, { size });

describe('fairer Buzzer', () => {
	const buzz = (player: string, arrivedAt: number, roundTrip: number) =>
		({ player, arrivedAt, roundTrip }) as any;

	it('gleicht eine langsame Leitung aus, aber höchstens 0,1 Sekunden', () => {
		expect(inOrder([buzz('nah', 1000, 10), buzz('fern', 1050, 90)])[0].player).toBe('fern');
		expect(inOrder([buzz('nah', 1000, 10), buzz('bremser', 1150, 900)])[0].player).toBe('nah');
	});
	it('erkennt übermenschliche Reaktion', () => {
		expect(tooFast(buzz('x', 1080, 0), 1000)).toBe(true);
		expect(tooFast(buzz('x', 1250, 0), 1000)).toBe(false);
	});

	it('wartet kurz auf langsame Leitungen und nimmt dann den fairen Ersten', () => {
		const table = start();
		table.gm('NEXT');
		table.show.roundTrip(table.a, 5);
		table.show.roundTrip(table.b, 95);
		table.show.buzz(table.a);
		table.advance(40);
		table.show.buzz(table.b);
		table.advance(100);
		expect(table.stage().who).toBe(table.b);
		const { buzzes } = table.full('gamemaster').desk!;
		expect(buzzes).toEqual([
			{ player: table.b, behindMs: 0 },
			{ player: table.a, behindMs: 50 },
		]);
	});

	it('nimmt nichts an, solange er zu oder die Uhr angehalten ist', () => {
		const table = start();
		table.buzz(table.a);
		expect(table.stage().who).toBeNull();
		table.gm('NEXT');
		table.show.desk({ do: 'clock', paused: true });
		table.buzz(table.a);
		expect(table.stage().who).toBeNull();
	});
});

describe('Spiel und Show', () => {
	it('lässt Nachrichten nur von der richtigen Rolle und mit gültigem Inhalt durch', () => {
		const table = start();
		table.gm('SAY', 'vom Gamemaster');
		table.send(table.a, 'SAY', 5);
		table.send(table.a, 'toString', 'x');
		table.send(table.a, 'SAY', 'gültig');
		expect(table.stage().said).toEqual(['gültig']);
		table.send(table.b, 'MOVE');
		expect(table.turn()).toBe(table.a);
		table.send(table.a, 'MOVE');
		expect(table.turn()).toBe(table.b);
	});

	it('hält bei einem Fehler nur das Spiel an, auch aus einer Uhr heraus', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		for (const type of ['CRASH', 'LATER']) {
			const table = start();
			table.send(table.a, type);
			table.advance(1_000);
			expect(table.fault()).toBeTruthy();
			expect(table.full('stage').paused).toBe(true);
			table.show.desk({ do: 'clock', paused: false });
			table.send(table.a, 'SAY', 'weiter');
			expect(table.stage().said).toEqual(['weiter']);
		}
		vi.restoreAllMocks();
	});

	it('lässt ein beendetes Spiel nichts mehr verändern', () => {
		const table = start();
		table.gm('END');
		expect(table.points()).toEqual([0, 0]);
		expect(table.over()).toEqual({ winner: null });
	});

	it('zählt Spiel 2 zwei Punkte und erklärt den Sieger der Show', () => {
		const table = start();
		table.show.desk({ do: 'configure', targetPoints: 3 });
		const win = () => {
			table.gm('NEXT');
			table.buzz(table.a);
			table.gm('JUDGE', true);
			table.gm('END');
			table.show.desk({ do: 'showResult' });
		};
		win();
		expect(table.full('stage')).toMatchObject({ phase: 'result', result: { points: 1 } });
		table.show.desk({ do: 'prepare', game: 'spiel' });
		table.show.desk({ do: 'startGame', force: true });
		win();
		expect(table.full('stage').teams[0].showPoints).toBe(3);
		expect(table.full('stage').phase).toBe('winner');
	});

	it('hält die Uhr an und lässt sie mit der Restzeit weiterlaufen', () => {
		const table = start();
		table.gm('NEXT');
		table.advance(4_000);
		table.show.desk({ do: 'clock', paused: true });
		table.advance(60_000);
		expect(table.full('stage').countdown?.remainingMs).toBe(6_000);
		table.show.desk({ do: 'clock', paused: false });
		table.advance(5_999);
		expect(table.full('stage').roundOpen).toBe(true);
		table.advance(1);
		expect(table.full('stage').roundOpen).toBe(false);
	});

	it('nimmt den letzten Punkt zurück', () => {
		const table = start();
		table.show.desk({ do: 'points', team: table.cyan, kind: 'show', delta: 4 });
		table.show.desk({ do: 'points', team: table.cyan, kind: 'show', delta: 1 });
		table.show.desk({ do: 'undo' });
		expect(table.full('stage').teams[1].showPoints).toBe(4);
	});

	it('zeigt den Gesamtsieg auch nach Punkten von Hand, aber nie zu früh', () => {
		const table = start();
		table.show.desk({ do: 'abortGame' });
		expect(() => table.show.desk({ do: 'screen', phase: 'winner' })).toThrow(/genug Punkte/);
		table.show.desk({ do: 'points', team: table.cyan, kind: 'show', delta: 11 });
		table.show.desk({ do: 'screen', phase: 'winner' });
		expect(table.full('stage').phase).toBe('winner');
	});

	it('startet nicht, solange etwas fehlt, ausser der Gamemaster will es so', () => {
		const table = start();
		table.show.desk({ do: 'abortGame' });
		table.show.desk({ do: 'prepare', game: 'spiel' });
		expect(() => table.show.desk({ do: 'startGame' })).toThrow(/Lädt das Spiel noch.*Ohne Kamera/);
		for (const id of table.ids) {
			table.show.ready(id, ['hash']);
			table.show.report(id, { kind: 'camera', status: 'live' });
		}
		table.show.desk({ do: 'startGame' });
		expect(table.full('stage')).toMatchObject({ phase: 'game', gameNumber: 1 });
	});

	it('startet nie ohne Gegner', () => {
		const table = start();
		table.show.desk({ do: 'abortGame' });
		table.show.desk({ do: 'assign', player: table.b, team: null });
		table.show.desk({ do: 'prepare', game: 'spiel' });
		expect(() => table.show.desk({ do: 'startGame', force: true })).toThrow(/geht nur 1 gegen 1/);
	});

	it('spricht bei Einzelspielern nie von Teams', () => {
		const table = start();
		table.show.desk({ do: 'renameTeam', team: table.violett, name: 'Die Füchse' });
		const add = () =>
			table.show.desk({ do: 'points', team: table.violett, kind: 'show', delta: 1 });
		add();
		expect(table.full('gamemaster').desk!.canUndo).toBe('+1 von Hand für Anna');
		table.show.desk({ do: 'abortGame' });
		table.show.join('Cem');
		add();
		expect(table.full('gamemaster').desk!.canUndo).toBe('+1 von Hand für Die Füchse');
	});

	it('liest die Sätze fürs Team nur bei 2 gegen 2 vor', () => {
		const rules = (size: 1 | 2) => {
			const table = start(size);
			table.show.desk({ do: 'abortGame' });
			table.show.desk({ do: 'prepare', game: 'spiel' });
			return table.full('gamemaster').desk!.rulesText;
		};
		expect(rules(1)).toBe('Regel.');
		expect(rules(2)).toBe('Regel. Nur im Team.');
	});

	it('blendet Kameras erst ein, wenn der Gamemaster es will', () => {
		const table = start();
		const shown = () => table.full('stage').people.map((person) => person.cameraShown);
		expect(shown()).toEqual([false, false]);
		table.show.desk({ do: 'showCamera', player: table.b, on: true });
		expect(shown()).toEqual([false, true]);
		table.restart();
		expect(shown()).toEqual([false, true]);
		table.show.desk({ do: 'showCamera', on: true });
		expect(shown()).toEqual([true, true]);
		table.show.desk({ do: 'resetShow' });
		expect(shown()).toEqual([false, false]);
	});

	it('zeigt Codes und Fairplay nur dem Gamemaster', () => {
		const table = start();
		for (const view of [table.full('stage'), table.full('player', table.a)]) {
			expect(view.desk).toBeUndefined();
			expect(JSON.stringify(view)).not.toContain(table.show.joinCode);
			expect(JSON.stringify(view)).not.toContain(table.show.stageKey);
		}
	});

	it('nimmt als eigenen Kamera-Link nur vdo.ninja', () => {
		const table = start();
		const set = (gamemasterLink: string) => table.show.desk({ do: 'configure', gamemasterLink });
		for (const bad of [
			'javascript:alert(1)',
			'http://vdo.ninja/?view=x',
			'https://vdo.ninja.example.com/',
			'https://vdo.ninja@example.com/',
		]) {
			expect(() => set(bad)).toThrow(/vdo.ninja/);
		}
		set('https://vdo.ninja/?view=x');
		expect(table.full('stage').gamemaster.link).toBe('https://vdo.ninja/?view=x');
	});
});

describe('Musik', () => {
	const music = (table: ReturnType<typeof start>) => table.full('stage').music;

	it('läuft mit dem Spiel an und hört mit ihm auf', () => {
		const table = start();
		expect(music(table)).toBe(true);
		table.gm('END');
		expect(music(table)).toBe(false);
		table.show.desk({ do: 'showResult' });
		table.show.desk({ do: 'prepare', game: 'spiel' });
		expect(music(table)).toBe(false);
		table.show.desk({ do: 'startGame', force: true });
		expect(music(table)).toBe(true);
		table.show.desk({ do: 'abortGame' });
		expect(music(table)).toBe(false);
	});

	it('kommt nach einem Neustart und bei «Runde wiederholen» zurück', () => {
		const table = start();
		table.gm('NEXT');
		table.restart();
		expect(music(table)).toBe(true);
		table.gm('NEXT');
		table.gm('END');
		table.show.desk({ do: 'repeatRound' });
		expect(music(table)).toBe(true);
	});
});

describe('Plätze', () => {
	it('gibt einen Platz vor der Show nach zwei Minuten frei, während der Show nie', () => {
		const table = start();
		table.drop(table.a);
		table.advance(LOBBY_GRACE_MS * 10);
		expect(table.full('stage').people).toHaveLength(2);

		table.show.desk({ do: 'resetShow' });
		table.drop(table.b);
		table.advance(LOBBY_GRACE_MS);
		expect(table.full('stage').people.map((person) => person.id)).not.toContain(table.b);
	});

	it('übersteht einen Neustart des Servers mitten im Spiel', () => {
		const table = start(2);
		table.gm('NEXT');
		table.buzz(table.d);
		table.gm('JUDGE', true);
		table.send(table.a, 'MOVE');
		const turn = table.turn();
		table.restart();
		expect(table.full('stage')).toMatchObject({ phase: 'game', started: true });
		expect(table.points()).toEqual([0, 1]);
		expect(table.full('stage').people.every((person) => person.connected)).toBe(true);
		expect(turn).toBe(table.b);
		table.gm('NEXT');
		table.buzz(table.a);
		expect(table.stage().who).toBe(table.a);
	});
});

describe('ein Bild für alle', () => {
	it('zeigt der Bank und der Vorschau am Pult das Bild der Bühne', () => {
		const table = start();
		const guest = table.show.join('Gast');
		expect(guest.team).toBeNull();
		table.send(table.a, 'SAY', 'Hallo');
		expect(table.player(guest.id)).toEqual(table.stage());
		expect(table.full('gamemaster').desk!.picture).toEqual(table.stage());
		expect(table.full('stage').desk).toBeUndefined();
	});
});

describe('Fairplay', () => {
	const lightOf = (table: ReturnType<typeof start>, id: any) =>
		table.full('gamemaster').desk!.status[id as never] as any;

	it('stuft Meldungen wie im Plan ein', () => {
		expect(light([], true)).toBe('green');
		expect(light([{ kind: 'left-window', ms: 400 }], true)).toBe('green');
		expect(light([{ kind: 'left-window', ms: 4000 }], false)).toBe('yellow');
		expect(light([{ kind: 'left-window', ms: 4000 }], true)).toBe('red');
		expect(light([{ kind: 'pasted' }], false)).toBe('red');
		expect(light([{ kind: 'too-fast' }, { kind: 'camera-off' }], false)).toBe('red');
	});

	it('misst selbst, wie lange jemand in der Runde weg war', () => {
		const table = start();
		table.show.report(table.a, { kind: 'away', away: true });
		table.advance(60_000);
		table.gm('NEXT');
		expect(lightOf(table, table.a).away).toBe(true);
		table.advance(5_000);
		table.show.report(table.a, { kind: 'away', away: false });
		expect(table.full('gamemaster').desk!.signals).toMatchObject([
			{ player: table.a, kind: 'left-window', ms: 5_000 },
		]);
		expect(lightOf(table, table.a).light).toBe('yellow');
	});

	it('wird rot, wenn jemand weg war und dann richtig antwortet', () => {
		const table = start();
		table.gm('NEXT');
		table.show.report(table.a, { kind: 'away', away: true });
		table.advance(3_000);
		table.show.report(table.a, { kind: 'away', away: false });
		table.buzz(table.a);
		table.gm('JUDGE', true);
		expect(lightOf(table, table.a).light).toBe('red');
		expect(lightOf(table, table.b).light).toBe('green');
	});

	it('meldet zu schnelles Buzzern und eine dunkle Kamera', () => {
		const table = start();
		table.show.report(table.b, { kind: 'camera', status: 'live' });
		table.gm('NEXT');
		table.advance(50);
		table.buzz(table.a);
		table.show.report(table.b, { kind: 'camera', status: 'failed' });
		table.advance(3_000);
		const kinds = table.full('gamemaster').desk!.signals.map(({ player, kind }) => [player, kind]);
		expect(kinds).toEqual([
			[table.a, 'too-fast'],
			[table.b, 'camera-off'],
		]);
	});

	it('meldet ausserhalb einer Runde und auf Stufe «Locker» nichts', () => {
		const table = start();
		table.show.report(table.a, { kind: 'pasted' });
		expect(table.full('gamemaster').desk!.signals).toEqual([]);
		table.show.desk({ do: 'resetShow' });
		table.show.desk({ do: 'configure', fairplay: 'relaxed' });
		table.show.desk({ do: 'prepare', game: 'spiel' });
		table.show.desk({ do: 'startGame', force: true });
		table.gm('NEXT');
		table.show.report(table.a, { kind: 'pasted' });
		expect(table.full('gamemaster').desk!.signals).toEqual([]);
	});

	it('schaltet in der Runde den Ton der Gegner stumm, nie den der Bühne', () => {
		const table = start(2);
		expect(table.full('player', table.a).muted).toEqual([]);
		table.gm('NEXT');
		expect(table.full('player', table.a).muted).toEqual([table.b, table.d]);
		expect(table.full('stage').muted).toEqual([]);
	});

	it('lässt die Stufe während der Show nicht ändern', () => {
		expect(() => start().show.desk({ do: 'configure', fairplay: 'strict' })).toThrow(/ganze Show/);
	});
});

describe('Testrunde', () => {
	const practiced: ServerGame = {
		...quiz,
		settings: [
			{ key: 'words', label: 'Wörter', type: 'list', fields: [], default: [{}, {}] },
			{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 5 },
		],
		practice: { words: [{ example: 1 }], toWin: 1 },
		create(ctx, settings) {
			const drawn: unknown[] = [];
			const base = quiz.create(ctx, settings);
			return {
				...base,
				onMessage(type, payload, player) {
					if (type === 'NEXT') drawn.push(ctx.draw('words') ?? null);
					base.onMessage(type, payload, player);
				},
				view: () => ({ drawn, left: ctx.remaining('words') }),
			};
		},
	};
	const begin = () => playtest(practiced, { practice: true });
	const score = (table: ReturnType<typeof begin>) => {
		table.gm('NEXT');
		table.buzz(table.a);
		table.gm('JUDGE', true);
	};

	it('nimmt nur die Beispiele und braucht keinen Eintrag des Spiels auf', () => {
		const table = begin();
		score(table);
		expect(table.stage()).toEqual({ drawn: [{ example: 1 }], left: 0 });
		expect(table.full('stage')).toMatchObject({
			gameNumber: 1,
			game: { practice: true, goal: 1 },
		});
		table.show.desk({ do: 'startGame', force: true });
		expect(table.full('stage')).toMatchObject({
			gameNumber: 1,
			game: { practice: false, goal: 5, view: { drawn: [], left: 2 } },
		});
	});

	it('hinterlässt weder Punkte noch etwas zum Zurücknehmen', () => {
		const table = begin();
		score(table);
		expect(table.points()).toEqual([1, 0]);
		table.show.desk({ do: 'endPractice' });
		const view = table.full('gamemaster');
		expect(view.phase).toBe('rules');
		expect(view.desk).toMatchObject({ canUndo: null, signals: [], canPractice: true });
		expect(view.desk!.rulesText).toMatch(/Regel/);
		expect(table.points()).toEqual([0, 0]);
		expect(() => table.show.desk({ do: 'endPractice' })).toThrow(/keine Testrunde/);
	});

	it('lässt sich wiederholen und kennt keinen Sieger', () => {
		const table = begin();
		score(table);
		table.gm('END');
		expect(table.over()).toEqual({ winner: table.violett });
		expect(() => table.show.desk({ do: 'showResult' })).toThrow();
		table.show.desk({ do: 'startGame', force: true, practice: true });
		expect(table.stage()).toEqual({ drawn: [], left: 1 });
		table.show.desk({ do: 'abortGame' });
		expect(table.full('stage').gameNumber).toBe(0);
	});

	it('steht nach einem Neustart des Servers wieder bei den Regeln', () => {
		const table = begin();
		score(table);
		table.restart();
		expect(table.full('stage')).toMatchObject({ phase: 'rules', game: { practice: false } });
		expect(table.points()).toEqual([0, 0]);
	});

	it('gibt es nur, wenn das Spiel Beispiele hat', () => {
		expect(() => playtest(quiz, { practice: true })).toThrow(/keine Testrunde/);
	});
});

describe('Discord-Stream', () => {
	const mayStream = (table: ReturnType<typeof start>) =>
		table.full('stage').people.map((person) => person.mayStream);

	it('ist nur mit Erlaubnis des Gamemasters möglich, und die übersteht einen Neustart', () => {
		const table = start();
		expect(mayStream(table)).toEqual([false, false]);
		table.show.desk({ do: 'allowStream', player: table.b, on: true });
		table.restart();
		expect(mayStream(table)).toEqual([false, true]);
		table.show.desk({ do: 'allowStream', player: table.b, on: false });
		expect(mayStream(table)).toEqual([false, false]);
	});

	it('ändert nichts daran, dass das Verlassen des Fensters gemeldet wird', () => {
		const table = start();
		table.show.desk({ do: 'allowStream', player: table.a, on: true });
		table.gm('NEXT');
		table.show.report(table.a, { kind: 'away', away: true });
		table.advance(3_000);
		table.show.report(table.a, { kind: 'away', away: false });
		expect(table.full('gamemaster').desk!.signals).toHaveLength(1);
	});
});
