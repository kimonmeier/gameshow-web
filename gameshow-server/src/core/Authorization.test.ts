import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { ShowManager } from './ShowManager';
import { MemoryGameManager } from '../games/memory/MemoryGameManager';
import { gamemasterOnly, isGamemaster, resolveGamemasterSecret } from './Authorization';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';

describe('gamemasterOnly', () => {
	it('runs the handler for a gamemaster socket', () => {
		const handler = vi.fn();
		const socket = new FakeSocket('gamemaster');

		gamemasterOnly(socket.asAppSocket(), 'TEST', handler)('payload');

		expect(handler).toHaveBeenCalledWith('payload');
	});

	it('swallows the call for a player socket', () => {
		const handler = vi.fn();
		const socket = new FakeSocket('player');
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		gamemasterOnly(socket.asAppSocket(), 'TEST', handler)('payload');

		expect(handler).not.toHaveBeenCalled();
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});

	it('identifies roles', () => {
		expect(isGamemaster(new FakeSocket('gamemaster').asAppSocket())).toBe(true);
		expect(isGamemaster(new FakeSocket('player').asAppSocket())).toBe(false);
	});
});

describe('resolveGamemasterSecret', () => {
	const original = process.env.GAMEMASTER_SECRET;

	afterEach(() => {
		if (original === undefined) {
			delete process.env.GAMEMASTER_SECRET;
		} else {
			process.env.GAMEMASTER_SECRET = original;
		}
	});

	it('uses the configured secret', () => {
		process.env.GAMEMASTER_SECRET = 'a-real-secret';

		expect(resolveGamemasterSecret()).toBe('a-real-secret');
	});

	it('warns loudly and generates one when unset', () => {
		delete process.env.GAMEMASTER_SECRET;
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		const secret = resolveGamemasterSecret();

		expect(secret.length).toBeGreaterThan(0);
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});
});

describe('a player socket cannot drive the show', () => {
	let show: FakeShow;
	let show_: ShowManager;
	let memory: MemoryGameManager;
	let playerSocket: FakeSocket;
	let memoryPlayerSocket: FakeSocket;
	let playerA: PlayerId;

	beforeEach(() => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		show = new FakeShow();
		show_ = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock,
		);
		memory = new MemoryGameManager(show.contextFor('memory'));
		playerA = show.addPlayer('A');
		show.addPlayer('B');
		show.giveControl(playerA);
		playerSocket = show.connect(show_, playerA);
		memoryPlayerSocket = show.connect(memory, playerA);
		show.recorder.clear();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('cannot start the show', () => {
		playerSocket.fire('START_SHOW', 5);

		expect(show.recorder.sent('SHOW_STARTED')).toBe(false);
	});

	it('cannot award itself show points', () => {
		playerSocket.fire('CHANGE_SHOW_POINTS', playerA, 99);

		expect(show.playerManager.getShowPoints(playerA)).toBe(0);
	});

	it('cannot award itself game points', () => {
		playerSocket.fire('CHANGE_GAME_POINTS', playerA, 99);

		expect(show.playerManager.getGamePoints(playerA)).toBe(0);
	});

	it('cannot grant itself control', () => {
		playerSocket.fire('GIVE_PLAYER_CONTROL', playerA);

		expect(show.recorder.sent('PLAYER_CONTROL_GIVEN')).toBe(false);
	});

	it('cannot unlock the buzzer', () => {
		playerSocket.fire('RELEASE_BUZZER');

		expect(show.recorder.sent('BUZZER_RELEASED')).toBe(false);
	});

	it('cannot trigger sounds', () => {
		playerSocket.fire('PLAY_SOUND', 0);

		expect(show.recorder.sent('SOUND_STARTED')).toBe(false);
	});

	it('cannot start a memory game', () => {
		memoryPlayerSocket.fire('START_MEMORY', { anzCol: 4, anzRows: 4 }, 3);

		expect(show.recorder.sent('START_MEMORY')).toBe(false);
	});

	it('cannot skip to the next round', () => {
		memoryPlayerSocket.fire('PLAY_NEXT_ROUND');

		expect(show.recorder.sent('CHANGE_PHASE')).toBe(false);
	});

	it('can still buzz', () => {
		playerSocket.fire('PLAYER_BUZZED', 42);

		expect(show.recorder.sent('PLAYER_BUZZED')).toBe(true);
	});

	it('can still click a card', () => {
		const gm = show.connectGamemaster(memory);
		gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);
		show.recorder.clear();

		memoryPlayerSocket.fire('CLICK_CARD', { x: 0, y: 0 });

		expect(show.recorder.sent('CARD_OPENED')).toBe(true);
	});
});
