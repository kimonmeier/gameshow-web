import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShowManager } from './ShowManager';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import { PlayerId, asGameId } from 'gameshow-lib/OpaqueTypes';

describe('expert overrides', () => {
	let show: FakeShow;
	let manager: ShowManager;
	let playerA: PlayerId;
	let playerSocket: FakeSocket;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		manager = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock
		);
		playerA = show.addPlayer('A');
		show.addPlayer('B');
		playerSocket = show.connect(manager, playerA);
		gm = show.connectGamemaster(manager);
		show.recorder.clear();
	});

	describe('FORCE_SCREEN', () => {
		it('broadcasts a screen change', () => {
			gm.fire('FORCE_SCREEN', ShowScreen.PAUSE, undefined);

			expect(show.recorder.firstArgsOf('CHANGE_SCREEN')).toEqual([ShowScreen.PAUSE]);
		});

		it('routes the in-game screen through the normal game-start event', () => {
			gm.fire('FORCE_SCREEN', ShowScreen.INGAME, 'memory');

			expect(show.recorder.firstArgsOf('GAME_SCREEN_STARTED')?.[0]).toBe('memory');
		});

		it('ignores an in-game switch with no game id', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

			gm.fire('FORCE_SCREEN', ShowScreen.INGAME, undefined);

			expect(show.recorder.sent('GAME_SCREEN_STARTED')).toBe(false);
			warn.mockRestore();
		});

		it('records the running game so a late joiner lands on it', () => {
			gm.fire('FORCE_SCREEN', ShowScreen.INGAME, 'kartenkunde');

			expect(manager.buildSnapshot().runningGameId).toBe('kartenkunde');
		});

		it('clears the running game when leaving the in-game screen', () => {
			gm.fire('FORCE_SCREEN', ShowScreen.INGAME, 'memory');
			gm.fire('FORCE_SCREEN', ShowScreen.PAUSE, undefined);

			expect(manager.buildSnapshot().runningGameId).toBeNull();
		});

		it('is refused for a player socket', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

			playerSocket.fire('FORCE_SCREEN', ShowScreen.PAUSE, undefined);

			expect(show.recorder.sent('CHANGE_SCREEN')).toBe(false);
			warn.mockRestore();
		});
	});

	describe('FORCE_FINISH_GAME', () => {
		it('ends the running game and announces a winner', () => {
			show.playerManager.setGamePoints(playerA, 3);
			show.recorder.clear();

			gm.fire('FORCE_FINISH_GAME');

			expect(show.recorder.firstArgsOf('PLAYER_WON_CURRENT_GAME')?.[0]).toBe(playerA);
		});

		it('unsticks a game where nobody scored, as a draw', () => {
			gm.fire('FORCE_FINISH_GAME');

			expect(show.recorder.sent('GAME_ENDED_IN_DRAW')).toBe(true);
		});

		it('is refused for a player socket', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			show.playerManager.setGamePoints(playerA, 3);
			show.recorder.clear();

			playerSocket.fire('FORCE_FINISH_GAME');

			expect(show.recorder.sent('PLAYER_WON_CURRENT_GAME')).toBe(false);
			warn.mockRestore();
		});
	});

	describe('FORCE_STATE_SYNC', () => {
		it('re-broadcasts the snapshot to everyone', () => {
			gm.fire('FORCE_STATE_SYNC');

			expect(show.recorder.sent('STATE_SYNC')).toBe(true);
		});

		it('sends the current roster in the re-sync', () => {
			gm.fire('FORCE_STATE_SYNC');

			const snapshot = show.recorder.firstArgsOf('STATE_SYNC')?.[0] as { players: unknown[] };
			expect(snapshot.players).toHaveLength(2);
		});

		it('is refused for a player socket', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

			playerSocket.fire('FORCE_STATE_SYNC');

			expect(show.recorder.sent('STATE_SYNC')).toBe(false);
			warn.mockRestore();
		});
	});
});

describe('GAME_SCREEN_STARTED argument shape', () => {
	let show: FakeShow;
	let manager: ShowManager;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		manager = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock
		);
		show.addPlayer('A');
		gm = show.connectGamemaster(manager);
		show.recorder.clear();
	});

	it('sends immediate=false on a normal game start', () => {
		show.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } }
		});

		// Regression: this used to be omitted. socket.io's connectionStateRecovery
		// appends an offset string to every broadcast, so an absent trailing
		// argument arrived at the client as that string - always truthy - and the
		// title card was skipped on every single game start.
		expect(show.recorder.firstArgsOf('GAME_SCREEN_STARTED')).toEqual(['memory', 1, false]);
	});

	it('sends immediate=true when a moderator forces the screen', () => {
		gm.fire('FORCE_SCREEN', ShowScreen.INGAME, 'memory');

		expect(show.recorder.firstArgsOf('GAME_SCREEN_STARTED')).toEqual(['memory', 1, true]);
	});
});
