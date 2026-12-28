import { beforeEach, describe, expect, it } from 'vitest';
import { assertUniqueGameIds, findGameModule, serverGameModules } from './registry';
import { FakeShow, FakeSocket } from '../testing/FakeShow';
import { ShowManager } from '../core/ShowManager';
import { GameInstance } from '../core/GameContext';
import { MemoryCard } from 'gameshow-lib/games/memory/MemoryCard';
import { PlayerId, asGameId } from 'gameshow-lib/OpaqueTypes';

describe('game registry', () => {
	it('exposes at least one game', () => {
		expect(serverGameModules.length).toBeGreaterThan(0);
	});

	it('gives every module an id and a display name', () => {
		for (const module of serverGameModules) {
			expect(module.id, 'module needs an id').toBeTruthy();
			expect(module.displayName, `${module.id} needs a displayName`).toBeTruthy();
			expect(typeof module.create).toBe('function');
		}
	});

	it('has no duplicate ids', () => {
		expect(() => assertUniqueGameIds()).not.toThrow();
	});

	it('rejects a registry with duplicate ids', () => {
		const duplicate = [serverGameModules[0], serverGameModules[0]];

		expect(() => assertUniqueGameIds(duplicate)).toThrow(/duplicate/i);
	});

	it('finds a module by id', () => {
		expect(findGameModule(asGameId('memory'))?.displayName).toBe('Memory');
	});

	it('returns undefined for an unknown id', () => {
		expect(findGameModule(asGameId('does-not-exist'))).toBeUndefined();
	});

	it('builds every registered module against a context without throwing', () => {
		const show = new FakeShow();

		for (const module of serverGameModules) {
			expect(() => module.create(show.contextFor(module.id))).not.toThrow();
		}
	});
});

/**
 * Proves the seam works: a game reports a score over the bus and the show core
 * - which knows nothing about that game - credits it.
 */
describe('a game module composed with the show core', () => {
	let show: FakeShow;
	let showManager: ShowManager;
	let memory: GameInstance;
	let playerA: PlayerId;
	let playerSocket: FakeSocket;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		showManager = new ShowManager(
			show.connection,
			show.playerManager,
			show.historyManager,
			show.eventbus,
			show.clock,
		);
		memory = findGameModule(asGameId('memory'))!.create(show.contextFor(asGameId('memory')));

		playerA = show.addPlayer('A');
		show.addPlayer('B');

		// Control flows from the real show core here, so SWAP_CONTROLS moves it.
		show.useControlFrom(() => showManager.controlHolders);
		showManager.givePlayersControl();
		show.connect(showManager, playerA);
		playerSocket = show.connect(memory, playerA);
		gm = show.connectGamemaster(memory);
		show.recorder.clear();
	});

	/**
	 * The real board with icons. NEW_CARDS_SELECTED deliberately no longer
	 * carries them, so tests read the module's own state instead.
	 */
	function dealtCards(): MemoryCard[] {
		return (memory as unknown as { cards: MemoryCard[] }).cards;
	}

	it('credits a match to the scoreboard the show core owns', () => {
		gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);
		const cards = dealtCards();
		const [first, second] = cards.filter((card) => card.icon === cards[0].icon);

		playerSocket.fire('CLICK_CARD', first.position);
		playerSocket.fire('CLICK_CARD', second.position);

		expect(show.playerManager.getGamePoints(playerA)).toBe(1);
	});

	it('counts the game so the show can weight the award', () => {
		gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);
		const cards = dealtCards();

		for (const icon of new Set(cards.map((card) => card.icon))) {
			const [first, second] = cards.filter((card) => card.icon === icon);
			playerSocket.fire('CLICK_CARD', first.position);
			playerSocket.fire('CLICK_CARD', second.position);
		}

		// Clearing the last round ends the game, which the show core picks up.
		expect(show.recorder.sent('PLAYER_WON_CURRENT_GAME')).toBe(true);

		show.advance(10_000);
		expect(show.playerManager.getShowPoints(playerA)).toBe(1);
	});

	it('offers a snapshot once a board is in play', () => {
		expect(memory.getSnapshot?.()).toBeUndefined();

		gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);

		expect(memory.getSnapshot?.()).toBeDefined();
	});

	it('withholds face-down icons from the snapshot', () => {
		gm.fire('START_MEMORY', { anzCol: 4, anzRows: 2 }, 1);

		const snapshot = memory.getSnapshot?.() as {
			cards: { icon?: string; matched: boolean }[];
		};

		expect(snapshot.cards).toHaveLength(8);
		expect(
			snapshot.cards.every((card) => card.icon === undefined),
			'a fresh board must not leak any icons',
		).toBe(true);
	});

	it('includes matched icons in the snapshot', () => {
		gm.fire('START_MEMORY', { anzCol: 2, anzRows: 2 }, 1);
		const cards = dealtCards();
		const [first, second] = cards.filter((card) => card.icon === cards[0].icon);

		playerSocket.fire('CLICK_CARD', first.position);
		playerSocket.fire('CLICK_CARD', second.position);

		const snapshot = memory.getSnapshot?.() as {
			cards: { icon?: string; matched: boolean }[];
		};

		expect(snapshot.cards.filter((card) => card.matched)).toHaveLength(2);
		expect(snapshot.cards.filter((card) => card.icon !== undefined)).toHaveLength(2);
	});
});
