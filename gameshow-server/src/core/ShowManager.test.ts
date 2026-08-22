import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShowManager } from './ShowManager';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { PlayerId, asGameId } from 'gameshow-lib/OpaqueTypes';

describe('ShowManager', () => {
	let show: FakeShow;
	let manager: ShowManager;
	let playerA: PlayerId;
	let playerB: PlayerId;
	let socketA: FakeSocket;
	let socketB: FakeSocket;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		manager = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock,
		);
		playerA = show.addPlayer('A');
		playerB = show.addPlayer('B');
		socketA = show.connect(manager, playerA);
		socketB = show.connect(manager, playerB);
		gm = show.connectGamemaster(manager);
		show.recorder.clear();
	});

	describe('starting the show', () => {
		it('forwards the target score (regression: the payload was dropped)', () => {
			gm.fire('START_SHOW', 7);

			expect(show.recorder.firstArgsOf('SHOW_STARTED')).toEqual([7]);
		});
	});

	describe('buzzer', () => {
		it('broadcasts the first buzz with its timestamp', () => {
			socketA.fire('PLAYER_BUZZED', 1234);

			expect(show.recorder.firstArgsOf('PLAYER_BUZZED')).toEqual([playerA, 1234]);
		});

		it('ignores a repeat buzz from the same player until released', () => {
			socketA.fire('PLAYER_BUZZED', 100);
			socketA.fire('PLAYER_BUZZED', 200);

			expect(show.recorder.count('PLAYER_BUZZED')).toBe(1);
		});

		it('lets a player buzz again after a release', () => {
			socketA.fire('PLAYER_BUZZED', 100);
			gm.fire('RELEASE_BUZZER');
			socketA.fire('PLAYER_BUZZED', 200);

			expect(show.recorder.count('PLAYER_BUZZED')).toBe(2);
			expect(show.recorder.sent('BUZZER_RELEASED')).toBe(true);
		});

		it('records each player separately', () => {
			socketA.fire('PLAYER_BUZZED', 100);
			socketB.fire('PLAYER_BUZZED', 150);

			expect(show.recorder.count('PLAYER_BUZZED')).toBe(2);
		});
	});

	describe('control', () => {
		it('gives and takes control', () => {
			gm.fire('GIVE_PLAYER_CONTROL', playerA);
			expect(show.recorder.firstArgsOf('PLAYER_CONTROL_GIVEN')).toEqual([playerA]);

			gm.fire('TAKE_PLAYER_CONTROL', playerA);
			expect(show.recorder.firstArgsOf('PLAYER_CONTROL_TAKEN')).toEqual([playerA]);
		});

		it('does not hand the same player control twice', () => {
			gm.fire('GIVE_PLAYER_CONTROL', playerA);
			gm.fire('GIVE_PLAYER_CONTROL', playerA);

			expect(show.recorder.count('PLAYER_CONTROL_GIVEN')).toBe(1);
		});

		it('swaps control to whoever does not hold it', () => {
			manager.givePlayerControl(playerA);
			show.recorder.clear();

			show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } });

			expect(show.recorder.of('PLAYER_CONTROL_TAKEN').map((e) => e.args[0])).toEqual([playerA]);
			expect(show.recorder.of('PLAYER_CONTROL_GIVEN').map((e) => e.args[0])).toEqual([playerB]);
		});

		it('swaps back on a second swap', () => {
			manager.givePlayerControl(playerA);
			show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } });
			show.recorder.clear();

			show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } });

			expect(show.recorder.of('PLAYER_CONTROL_GIVEN').map((e) => e.args[0])).toEqual([playerA]);
		});

		it('reports who holds control', () => {
			manager.givePlayerControl(playerB);

			expect(manager.controlHolders).toEqual([playerB]);
		});
	});

	describe('scoring over the bus', () => {
		it('credits a game point a module reported', () => {
			show.eventbus.dispatch({
				event: { type: 'PLAYER_SCORED', payload: { playerId: playerA, points: 1 } },
			});

			expect(show.playerManager.getGamePoints(playerA)).toBe(1);
		});

		it('accumulates repeated scores', () => {
			for (let i = 0; i < 3; i++) {
				show.eventbus.dispatch({
					event: { type: 'PLAYER_SCORED', payload: { playerId: playerA, points: 2 } },
				});
			}

			expect(show.playerManager.getGamePoints(playerA)).toBe(6);
		});
	});

	describe('finishing a game', () => {
		it('announces the player with the most game points', () => {
			show.playerManager.setGamePoints(playerA, 3);
			show.playerManager.setGamePoints(playerB, 5);
			show.recorder.clear();

			manager.finishCurrentGameAndAnnounceWinner();

			expect(show.recorder.firstArgsOf('PLAYER_WON_CURRENT_GAME')?.[0]).toBe(playerB);
		});

		it('credits show points immediately, so the scoreboard can animate to them', () => {
			show.playerManager.setGamePoints(playerA, 2);

			manager.finishCurrentGameAndAnnounceWinner();

			// The scoreboard screen animates the bar from the previous total to
			// the new one, so the client needs the new value up front.
			expect(show.playerManager.getShowPoints(playerA)).toBe(1);
		});

		it('holds the show-won announcement back until the scoreboard has played', () => {
			gm.fire('START_SHOW', 1);
			show.playerManager.setGamePoints(playerA, 2);

			manager.finishCurrentGameAndAnnounceWinner();
			expect(show.recorder.sent('SHOW_WON')).toBe(false);

			show.advance(10_000);

			expect(show.recorder.sent('SHOW_WON')).toBe(true);
		});

		it('awards show points, not game points (regression: it credited game points post-reset)', () => {
			show.playerManager.setGamePoints(playerA, 4);
			manager.finishCurrentGameAndAnnounceWinner();
			show.advance(10_000);

			expect(show.playerManager.getShowPoints(playerA)).toBe(1);
			expect(show.playerManager.getGamePoints(playerA)).toBe(0);
		});

		it('weights the award by the game number', () => {
			show.eventbus.dispatch({
				event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } },
			});
			show.eventbus.dispatch({
				event: { type: 'GAME_STARTED', payload: { gameId: asGameId('kartenkunde') } },
			});

			show.playerManager.setGamePoints(playerA, 4);
			manager.finishCurrentGameAndAnnounceWinner();
			show.advance(10_000);

			expect(show.playerManager.getShowPoints(playerA)).toBe(2);
		});

		it('reports a draw instead of crashing (regression: it threw when nobody led)', () => {
			show.playerManager.setGamePoints(playerA, 2);
			show.playerManager.setGamePoints(playerB, 2);
			show.recorder.clear();

			expect(() => manager.finishCurrentGameAndAnnounceWinner()).not.toThrow();

			expect(show.recorder.sent('GAME_ENDED_IN_DRAW')).toBe(true);
			expect(show.recorder.sent('PLAYER_WON_CURRENT_GAME')).toBe(false);
		});

		it('treats an untouched scoreboard as a draw rather than a winner', () => {
			manager.finishCurrentGameAndAnnounceWinner();

			expect(show.recorder.sent('GAME_ENDED_IN_DRAW')).toBe(true);
		});

		it('resets game points when the game ends', () => {
			show.playerManager.setGamePoints(playerA, 6);

			manager.finishCurrentGameAndAnnounceWinner();

			expect(show.playerManager.getGamePoints(playerA)).toBe(0);
		});

		it('takes control away from everyone', () => {
			manager.givePlayersControl();
			show.playerManager.setGamePoints(playerA, 1);
			show.recorder.clear();

			manager.finishCurrentGameAndAnnounceWinner();

			expect(show.recorder.count('PLAYER_CONTROL_TAKEN')).toBe(2);
		});

		it('runs when a game module asks for it over the bus', () => {
			show.playerManager.setGamePoints(playerA, 1);
			show.recorder.clear();

			show.eventbus.dispatch({
				event: { type: 'FINISH_GAME_ANNOUNCE_WINNER', payload: undefined },
			});

			expect(show.recorder.sent('PLAYER_WON_CURRENT_GAME')).toBe(true);
		});
	});

	describe('winning the show', () => {
		it('announces the show winner once the target score is reached', () => {
			gm.fire('START_SHOW', 2);
			show.eventbus.dispatch({
				event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } },
			});
			show.eventbus.dispatch({
				event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } },
			});

			show.playerManager.setGamePoints(playerA, 5);
			manager.finishCurrentGameAndAnnounceWinner();
			show.advance(10_000);

			expect(show.recorder.firstArgsOf('SHOW_WON')).toEqual([playerA]);
		});

		it('stays quiet while the target is not reached', () => {
			gm.fire('START_SHOW', 10);

			show.playerManager.setGamePoints(playerA, 5);
			manager.finishCurrentGameAndAnnounceWinner();
			show.advance(10_000);

			expect(show.recorder.sent('SHOW_WON')).toBe(false);
		});
	});
});

describe('control swapping edge cases', () => {
	let show: FakeShow;
	let manager: ShowManager;

	beforeEach(() => {
		show = new FakeShow();
		manager = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock
		);
	});

	it('keeps control with the only player instead of stranding it', () => {
		const solo = show.addPlayer('Solo');
		manager.givePlayerControl(solo);
		show.recorder.clear();

		show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } });

		// Regression: swapping used to hand control to "everyone not holding it",
		// which with one player is nobody - leaving the board permanently locked.
		expect(manager.controlHolders).toEqual([solo]);
		expect(show.recorder.sent('PLAYER_CONTROL_TAKEN')).toBe(false);
	});

	it('does nothing when there are no players at all', () => {
		expect(() =>
			show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } })
		).not.toThrow();
	});

	it('still alternates normally with two players', () => {
		const a = show.addPlayer('A');
		const b = show.addPlayer('B');
		manager.givePlayerControl(a);

		show.eventbus.dispatch({ event: { type: 'SWAP_CONTROLS', payload: undefined } });

		expect(manager.controlHolders).toEqual([b]);
	});
});
