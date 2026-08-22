import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { ShowManager } from './ShowManager';
import { RECONNECT_GRACE_MS } from './PlayerManager';
import { HistoryManager } from './HistoryManager';
import { findGameModule } from '../games/registry';
import { GameInstance } from './GameContext';
import { PlayerId, asGameId } from 'gameshow-lib/OpaqueTypes';
import { ShowSnapshot } from 'gameshow-lib/models/ShowSnapshot';

describe('reconnect grace period', () => {
	let show: FakeShow;
	let playerA: PlayerId;
	let token: string;
	let socket: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		socket = new FakeSocket('player', 'p1' as PlayerId);
		show.playerManager.registerSocket(socket.asAppSocket(), 'p1' as PlayerId);

		socket.fire('PLAYER_CONNECTING', 'A', 'link', (_id: PlayerId, rejoinToken: string) => {
			token = rejoinToken;
		});
		playerA = 'p1' as PlayerId;
		show.playerManager.setShowPoints(playerA, 4);
		show.recorder.clear();
	});

	it('hands out a rejoin token on connect', () => {
		expect(token).toBeTruthy();
	});

	it('keeps the player and their points when the socket drops', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);

		expect(show.playerManager.getPlayers()).toHaveLength(1);
		expect(show.playerManager.getShowPoints(playerA)).toBe(4);
	});

	it('marks the player as disconnected rather than gone', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);

		expect(show.playerManager.getPlayers()[0].connected).toBe(false);
		expect(show.recorder.sent('PLAYER_DISCONNECTED')).toBe(true);
		expect(show.recorder.sent('PLAYER_LEFT')).toBe(false);
	});

	it('restores the seat and score when the token comes back', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);
		show.advance(RECONNECT_GRACE_MS - 1_000);

		const returning = new FakeSocket('player', playerA);
		show.playerManager.registerSocket(returning.asAppSocket(), playerA);

		let recovered: PlayerId | undefined;
		returning.fire('PLAYER_REJOINING', token, (id: PlayerId | undefined) => {
			recovered = id;
		});

		expect(recovered).toBe(playerA);
		expect(show.playerManager.getShowPoints(playerA)).toBe(4);
		expect(show.playerManager.getPlayers()[0].connected).toBe(true);
	});

	it('survives a full grace period once the player is back', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);

		const returning = new FakeSocket('player', playerA);
		show.playerManager.registerSocket(returning.asAppSocket(), playerA);
		returning.fire('PLAYER_REJOINING', token, () => {});

		show.advance(RECONNECT_GRACE_MS * 2);

		expect(show.playerManager.getPlayers()).toHaveLength(1);
		expect(show.playerManager.getShowPoints(playerA)).toBe(4);
	});

	it('drops the player once the grace period expires', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);

		show.advance(RECONNECT_GRACE_MS + 1);

		expect(show.playerManager.getPlayers()).toHaveLength(0);
		expect(show.recorder.sent('PLAYER_LEFT')).toBe(true);
	});

	it('refuses a token that already expired', () => {
		show.playerManager.unregisterSocket(socket.asAppSocket(), playerA);
		show.advance(RECONNECT_GRACE_MS + 1);

		const returning = new FakeSocket('player', playerA);
		show.playerManager.registerSocket(returning.asAppSocket(), playerA);

		let recovered: PlayerId | undefined = playerA;
		returning.fire('PLAYER_REJOINING', token, (id: PlayerId | undefined) => {
			recovered = id;
		});

		expect(recovered).toBeUndefined();
	});

	it('refuses a token nobody was issued', () => {
		const stranger = new FakeSocket('player', 'nobody' as PlayerId);
		show.playerManager.registerSocket(stranger.asAppSocket(), 'nobody' as PlayerId);

		let recovered: PlayerId | undefined = playerA;
		stranger.fire('PLAYER_REJOINING', 'made-up-token', (id: PlayerId | undefined) => {
			recovered = id;
		});

		expect(recovered).toBeUndefined();
	});
});

describe('state snapshot', () => {
	let show: FakeShow;
	let manager: ShowManager;
	let memory: GameInstance;
	let playerA: PlayerId;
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
		memory = findGameModule(asGameId('memory'))!.create(show.contextFor(asGameId('memory')));
		manager.attachGames(new Map([[asGameId('memory'), memory]]));

		playerA = show.addPlayer('A');
		show.addPlayer('B');
		gm = show.connectGamemaster(manager);
		show.connectGamemaster(memory);
		show.recorder.clear();
	});

	function snapshot(): ShowSnapshot {
		return manager.buildSnapshot();
	}

	it('includes the roster with scores', () => {
		show.playerManager.setShowPoints(playerA, 3);

		const players = snapshot().players;

		expect(players).toHaveLength(2);
		expect(players.find((p) => p.id === playerA)?.showPoints).toBe(3);
	});

	it('reports whether the show has started and its target', () => {
		expect(snapshot().showStarted).toBe(false);

		gm.fire('START_SHOW', 6);

		expect(snapshot().showStarted).toBe(true);
		expect(snapshot().pointsNeededToWin).toBe(6);
	});

	it('reports who holds control', () => {
		manager.givePlayerControl(playerA);

		expect(snapshot().controlHolders).toEqual([playerA]);
	});

	it('reports the buzzer state', () => {
		expect(snapshot().buzzerLocked).toBe(false);

		gm.fire('LOCK_BUZZER');
		expect(snapshot().buzzerLocked).toBe(true);

		gm.fire('RELEASE_BUZZER');
		expect(snapshot().buzzerLocked).toBe(false);
	});

	it('reports the streamer details the gamemaster set', () => {
		gm.fire('SET_STREAMER_NAME', 'LH_Lucky');
		gm.fire('SET_STREAMER_CAM_LINK', 'https://example.invalid/cam');

		expect(snapshot().streamerName).toBe('LH_Lucky');
		expect(snapshot().gamemasterCamLink).toBe('https://example.invalid/cam');
	});

	it('carries the server clock so clients can localise deadlines', () => {
		expect(snapshot().serverNow).toBe(show.clock.now());
	});

	it('omits games with nothing in progress', () => {
		expect(snapshot().games).toEqual({});
	});

	it('includes a running game once it starts', () => {
		show.connectGamemaster(memory).fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);

		expect(snapshot().games['memory']).toBeDefined();
	});

	it('counts games as they are played', () => {
		show.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: asGameId('memory') } },
		});

		expect(snapshot().currentGameNumber).toBe(1);
	});
});

describe('history log', () => {
	it('no longer replays itself at a new socket', () => {
		const show = new FakeShow();
		const history = new HistoryManager(show.connection);
		const socket = new FakeSocket('player', 'p1' as PlayerId);
		const emit = vi.spyOn(socket, 'fire');

		history.SendAndSaveToHistory('BUZZER_LOCKED');
		history.SendAndSaveToHistory('BUZZER_RELEASED');
		history.registerSocket(socket.asAppSocket(), 'p1' as PlayerId);

		expect(emit).not.toHaveBeenCalled();
	});

	it('still records what happened, for the gamemaster', () => {
		const show = new FakeShow();
		const history = new HistoryManager(show.connection);

		history.SendAndSaveToHistory('BUZZER_LOCKED');
		history.SendAndSaveToHistory('BUZZER_RELEASED');

		expect(history.size).toBe(2);
		expect(history.entries.map((entry) => entry.event)).toEqual([
			'BUZZER_LOCKED',
			'BUZZER_RELEASED',
		]);
	});

	it('stays bounded on a long show', () => {
		const show = new FakeShow();
		const history = new HistoryManager(show.connection);

		for (let i = 0; i < 6_000; i++) {
			history.SaveToHistory('BUZZER_LOCKED');
		}

		expect(history.size).toBeLessThanOrEqual(5_000);
	});
});
