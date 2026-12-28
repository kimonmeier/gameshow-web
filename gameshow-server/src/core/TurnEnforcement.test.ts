import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { ShowManager } from './ShowManager';
import { MemoryGameManager } from '../games/memory/MemoryGameManager';
import { KartenkundeGameManager } from '../games/kartenkunde/KartenkundeGameManager';
import { PlayerId, asGameId } from 'gameshow-lib/OpaqueTypes';

const BERLIN = { lat: 52.52, lng: 13.405 };

/**
 * The client only disables its buttons. These cover the server refusing input
 * from a player who does not hold control - the console-open case.
 */
describe('turn enforcement', () => {
	let show: FakeShow;
	let playerA: PlayerId;
	let playerB: PlayerId;

	beforeEach(() => {
		show = new FakeShow();
		playerA = show.addPlayer('A');
		playerB = show.addPlayer('B');
	});

	describe('memory', () => {
		let memory: MemoryGameManager;
		let socketA: FakeSocket;
		let socketB: FakeSocket;
		let gm: FakeSocket;

		beforeEach(() => {
			memory = new MemoryGameManager(show.contextFor('memory'));
			socketA = show.connect(memory, playerA);
			socketB = show.connect(memory, playerB);
			gm = show.connectGamemaster(memory);

			show.giveControl(playerA);
			gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);
			show.recorder.clear();
		});

		it('accepts a click from the player holding control', () => {
			socketA.fire('CLICK_CARD', { x: 0, y: 0 });

			expect(show.recorder.sent('CARD_OPENED')).toBe(true);
		});

		it('refuses a click from the player whose turn it is not', () => {
			socketB.fire('CLICK_CARD', { x: 0, y: 0 });

			expect(show.recorder.sent('CARD_OPENED')).toBe(false);
		});

		it('does not leak the icon to a player acting out of turn', () => {
			socketB.fire('CLICK_CARD', { x: 0, y: 0 });

			expect(JSON.stringify(show.recorder.emits)).not.toContain('mdi:');
		});

		it('refuses every click once control is taken away', () => {
			show.takeControl(playerA);

			socketA.fire('CLICK_CARD', { x: 0, y: 0 });

			expect(show.recorder.sent('CARD_OPENED')).toBe(false);
		});

		it('scores nothing for a player acting out of turn', () => {
			const scored = vi.fn();
			show.eventbus.registerToEvent({ event: 'PLAYER_SCORED', listener: scored });

			socketB.fire('CLICK_CARD', { x: 0, y: 0 });
			socketB.fire('CLICK_CARD', { x: 1, y: 0 });

			expect(scored).not.toHaveBeenCalled();
		});
	});

	describe('kartenkunde', () => {
		let game: KartenkundeGameManager;
		let socketA: FakeSocket;
		let socketB: FakeSocket;
		let gm: FakeSocket;

		beforeEach(() => {
			game = new KartenkundeGameManager(show.contextFor('kartenkunde'));
			socketA = show.connect(game, playerA);
			socketB = show.connect(game, playerB);
			gm = show.connectGamemaster(game);

			show.giveControl(playerA);
			gm.fire('KARTENKUNDE_START', [{ id: 'q1', question: 'Wo?', location: BERLIN }], 1);
			show.recorder.clear();
		});

		it('accepts a guess from a player who holds control', () => {
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);

			expect(show.recorder.sent('KARTENKUNDE_GUESS_PLACED')).toBe(true);
		});

		it('refuses a guess from a player without control', () => {
			socketB.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);

			expect(show.recorder.sent('KARTENKUNDE_GUESS_PLACED')).toBe(false);
		});

		it('refuses a lock-in from a player without control', () => {
			socketB.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketB.fire('KARTENKUNDE_LOCK_IN');

			expect(show.recorder.sent('KARTENKUNDE_LOCKED_IN')).toBe(false);
		});
	});
});

describe('a game ends exactly once', () => {
	let show: FakeShow;
	let manager: ShowManager;
	let playerA: PlayerId;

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
		show.addPlayer('B');
		show.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } },
		});
		show.playerManager.setGamePoints(playerA, 3);
		show.recorder.clear();
	});

	it('announces the winner once even if asked twice', () => {
		manager.finishCurrentGameAndAnnounceWinner();
		manager.finishCurrentGameAndAnnounceWinner();

		expect(show.recorder.count('PLAYER_WON_CURRENT_GAME')).toBe(1);
	});

	it('does not award show points twice', () => {
		manager.finishCurrentGameAndAnnounceWinner();
		manager.finishCurrentGameAndAnnounceWinner();

		// Regression: two finish paths could both fire, doubling the award.
		expect(show.playerManager.getShowPoints(playerA)).toBe(1);
	});

	it('can finish again once the next game has started', () => {
		manager.finishCurrentGameAndAnnounceWinner();

		show.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: asGameId('kartenkunde') } },
		});
		show.playerManager.setGamePoints(playerA, 3);
		show.recorder.clear();

		manager.finishCurrentGameAndAnnounceWinner();

		expect(show.recorder.sent('PLAYER_WON_CURRENT_GAME')).toBe(true);
	});
});
