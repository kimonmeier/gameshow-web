import { beforeEach, describe, expect, it } from 'vitest';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { RECONNECT_GRACE_MS } from './PlayerManager';
import { PLAYER_COLOR_COUNT } from 'gameshow-lib/PlayerColor';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';

describe('player colour slots', () => {
	let show: FakeShow;

	beforeEach(() => {
		show = new FakeShow();
	});

	/** Joins a player through the same socket path production uses. */
	function join(id: string, name: string): { token: string; socket: FakeSocket } {
		const playerId = id as PlayerId;
		const socket = new FakeSocket('player', playerId);
		show.playerManager.registerSocket(socket.asAppSocket(), playerId);

		let token = '';
		socket.fire('PLAYER_CONNECTING', name, 'link', (_id: PlayerId, rejoin: string) => {
			token = rejoin;
		});

		return { token, socket };
	}

	it('gives the first two players distinct slots', () => {
		join('p1', 'A');
		join('p2', 'B');

		const [a, b] = show.playerManager.getPlayers();
		expect(a.colorIndex).toBe(0);
		expect(b.colorIndex).toBe(1);
	});

	it('announces the slot with the join, so clients agree from the start', () => {
		join('p1', 'A');

		expect(show.recorder.firstArgsOf('PLAYER_JOINED')).toEqual(['p1', 'A', 'link', 0]);
	});

	it('puts the slot in the snapshot for clients that join later', () => {
		join('p1', 'A');
		join('p2', 'B');

		const slots = show.playerManager.getSnapshot().map((entry) => entry.colorIndex);
		expect(slots).toEqual([0, 1]);
	});

	it('keeps a player on their slot across a reconnect', () => {
		const { token, socket } = join('p1', 'A');
		join('p2', 'B');

		show.playerManager.unregisterSocket(socket.asAppSocket(), 'p1' as PlayerId);
		show.advance(RECONNECT_GRACE_MS - 1_000);

		const returning = new FakeSocket('player', 'p1' as PlayerId);
		show.playerManager.registerSocket(returning.asAppSocket(), 'p1' as PlayerId);
		returning.fire('PLAYER_REJOINING', token, () => {});

		const player = show.playerManager.getPlayers().find((entry) => entry.id === 'p1');
		expect(player?.colorIndex).toBe(0);
	});

	it('never hands two connected players the same slot', () => {
		for (let i = 0; i < PLAYER_COLOR_COUNT; i++) {
			join(`p${i}`, `Player ${i}`);
		}

		const slots = show.playerManager.getPlayers().map((entry) => entry.colorIndex);
		expect(new Set(slots).size).toBe(PLAYER_COLOR_COUNT);
	});

	it('reuses a slot once its player is gone for good', () => {
		const { socket } = join('p1', 'A');
		join('p2', 'B');

		show.playerManager.unregisterSocket(socket.asAppSocket(), 'p1' as PlayerId);
		show.advance(RECONNECT_GRACE_MS + 1);

		join('p3', 'C');

		const player = show.playerManager.getPlayers().find((entry) => entry.id === 'p3');
		// Slot 0 came free when the first player was reaped, so a two-player
		// show stays on the first two colours instead of drifting upwards.
		expect(player?.colorIndex).toBe(0);
	});

	it('wraps rather than refusing a join beyond the palette', () => {
		for (let i = 0; i < PLAYER_COLOR_COUNT + 2; i++) {
			join(`p${i}`, `Player ${i}`);
		}

		const slots = show.playerManager.getPlayers().map((entry) => entry.colorIndex);
		expect(slots).toHaveLength(PLAYER_COLOR_COUNT + 2);
		expect(slots.every((slot) => slot >= 0 && slot < PLAYER_COLOR_COUNT)).toBe(true);
	});
});
