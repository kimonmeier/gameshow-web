import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryGameManager } from './MemoryGameManager';
import { FakeShow, FakeSocket } from '../../testing/FakeShow';
import { MemoryCard } from 'gameshow-lib/games/memory/MemoryCard';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
import { MemoryCardPosition } from 'gameshow-lib/games/memory/MemoryCardPosition';
import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';

describe('MemoryGameManager', () => {
	let show: FakeShow;
	let manager: MemoryGameManager;
	let playerA: PlayerId;
	let playerB: PlayerId;
	let socketA: FakeSocket;
	let socketB: FakeSocket;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		manager = new MemoryGameManager(show.contextFor('memory'));
		playerA = show.addPlayer('A');
		playerB = show.addPlayer('B');
		socketA = show.connect(manager, playerA);
		socketB = show.connect(manager, playerB);
		gm = show.connectGamemaster(manager);
		// Memory is turn-based; the server now refuses input without control.
		show.giveControl(playerA, playerB);
		show.recorder.clear();
	});

	/** Positions and labels, exactly as the clients receive them. */
	function dealtSlots(): { position: MemoryCardPosition; label: number }[] {
		const args = show.recorder.firstArgsOf('NEW_CARDS_SELECTED');
		expect(args, 'expected NEW_CARDS_SELECTED to have been sent').toBeDefined();
		return args![0] as { position: MemoryCardPosition; label: number }[];
	}

	/**
	 * The real board including icons. Only the snapshot exposes these, and only
	 * for revealed cards - so tests read the manager's own view instead.
	 */
	function dealtCards(): MemoryCard[] {
		return (manager as unknown as { cards: MemoryCard[] }).cards;
	}

	function startGame(cols = 2, rows = 2, rounds = 1): MemoryCard[] {
		gm.fire('START_MEMORY', { anzCol: cols, anzRows: rows }, rounds);
		return dealtCards();
	}

	/** The two positions holding the same icon, for a known board. */
	function pairFor(cards: MemoryCard[], icon: string): MemoryCard[] {
		return cards.filter((card) => card.icon === icon);
	}

	describe('dealing the board', () => {
		it('deals a full grid (regression: layout was never stored, so zero cards were dealt)', () => {
			const cards = startGame(4, 2);

			expect(cards).toHaveLength(8);
		});

		it('covers every grid position exactly once', () => {
			startGame(4, 2);
			const slots = dealtSlots();

			const positions = slots.map((slot) => `${slot.position.x},${slot.position.y}`).sort();
			const unique = new Set(positions);

			expect(unique.size).toBe(8);
			expect(positions).toEqual([
				'0,0', '0,1', '1,0', '1,1', '2,0', '2,1', '3,0', '3,1',
			]);
		});

		it('uses every icon exactly twice', () => {
			const cards = startGame(4, 4);

			const counts = new Map<string, number>();
			for (const card of cards) {
				counts.set(card.icon, (counts.get(card.icon) ?? 0) + 1);
			}

			expect(counts.size).toBe(8);
			for (const [icon, count] of counts) {
				expect(count, `icon ${icon} should appear exactly twice`).toBe(2);
			}
		});

		it('never deals an undefined icon (regression: Math.round could index past the array)', () => {
			for (let attempt = 0; attempt < 50; attempt++) {
				const localShow = new FakeShow();
				const localManager = new MemoryGameManager(localShow.contextFor('memory'));
				const id = localShow.addPlayer();
				localShow.giveControl(id);
				localShow.connect(localManager, id);
				const socket = localShow.connectGamemaster(localManager);
				socket.fire('START_MEMORY', { anzCol: 6, anzRows: 4 }, 1);

				const cards = (localManager as unknown as { cards: MemoryCard[] }).cards;
				expect(cards.every((card) => typeof card.icon === 'string' && card.icon.length > 0)).toBe(
					true,
				);
			}
		});

		it('does not accumulate cards across rounds (regression: cards was never reset)', () => {
			startGame(2, 2, 5);
			show.recorder.clear();

			gm.fire('PLAY_NEXT_ROUND');

			expect(dealtSlots()).toHaveLength(4);
		});

		it('rejects a grid with an odd number of cards', () => {
			expect(() => gm.fire('START_MEMORY', { anzCol: 3, anzRows: 3 }, 1)).toThrow(
				/even number of cards/i,
			);
		});

		it('rejects a grid larger than the available icon set', () => {
			expect(() => gm.fire('START_MEMORY', { anzCol: 40, anzRows: 40 }, 1)).toThrow(
				/distinct icons/i,
			);
		});
	});

	describe('keeping the solution secret', () => {
		it('never puts an icon in the deal (regression: the whole board was broadcast)', () => {
			startGame(4, 4);

			const payload = JSON.stringify(show.recorder.firstArgsOf('NEW_CARDS_SELECTED'));
			expect(payload).not.toContain('mdi:');
		});

		it('sends positions and labels only', () => {
			startGame(2, 2);

			expect(dealtSlots()).toEqual([
				{ position: { x: 0, y: 0 }, label: 1 },
				{ position: { x: 0, y: 1 }, label: 2 },
				{ position: { x: 1, y: 0 }, label: 3 },
				{ position: { x: 1, y: 1 }, label: 4 },
			]);
		});

		it('leaks no icon before any card is turned', () => {
			startGame(4, 4);

			// Everything the clients have received so far, in full.
			const everything = JSON.stringify(show.recorder.emits);
			expect(everything).not.toContain('mdi:');
		});

		it('discloses exactly one icon when a card is turned', () => {
			const cards = startGame(4, 4);
			show.recorder.clear();

			socketA.fire('CLICK_CARD', cards[0].position);

			const disclosed = JSON.stringify(show.recorder.emits).match(/mdi:[a-z-]+/g) ?? [];
			expect(new Set(disclosed)).toEqual(new Set([cards[0].icon]));
		});

		it('discloses no icons on the next deal either', () => {
			startGame(2, 2, 5);
			show.recorder.clear();

			gm.fire('PLAY_NEXT_ROUND');

			expect(JSON.stringify(show.recorder.emits)).not.toContain('mdi:');
		});
	});

	describe('flipping cards', () => {
		it('reports a card opening to the clients', () => {
			const cards = startGame();
			show.recorder.clear();

			socketA.fire('CLICK_CARD', cards[0].position);

			// The icon now travels with the reveal instead of with the deal.
			expect(show.recorder.firstArgsOf('CARD_OPENED')).toEqual([
				cards[0].position,
				cards[0].icon,
			]);
		});

		it('reports a score and keeps a matched pair open', () => {
			const cards = startGame();
			const [first, second] = pairFor(cards, cards[0].icon);
			const scored = vi.fn();
			show.eventbus.registerToEvent({ event: 'PLAYER_SCORED', listener: scored });
			show.recorder.clear();

			socketA.fire('CLICK_CARD', first.position);
			socketA.fire('CLICK_CARD', second.position);

			// The game announces the score; the show core owns the scoreboard.
			expect(scored).toHaveBeenCalledTimes(1);
			expect(scored.mock.calls[0][0].payload).toEqual({ playerId: playerA, points: 1 });
			expect(show.recorder.sent('SOUND_STARTED')).toBe(true);

			show.advance(5_000);
			expect(show.recorder.sent('CARD_CLOSED')).toBe(false);
		});

		it('closes both cards and swaps control on a mismatch', () => {
			const cards = startGame(2, 2);
			const first = cards[0];
			const mismatch = cards.find((card) => card.icon !== first.icon)!;

			const swapped = vi.fn();
			show.eventbus.registerToEvent({ event: 'SWAP_CONTROLS', listener: swapped });
			show.recorder.clear();

			socketA.fire('CLICK_CARD', first.position);
			socketA.fire('CLICK_CARD', mismatch.position);

			expect(swapped).toHaveBeenCalledTimes(1);
			expect(show.playerManager.getGamePoints(playerA)).toBe(0);

			expect(show.recorder.sent('CARD_CLOSED')).toBe(false);
			show.advance(2_000);

			const closed = show.recorder.of('CARD_CLOSED').map((entry) => entry.args[0]);
			expect(closed).toEqual([first.position, mismatch.position]);
		});

		it('ignores a click on a position with no card', () => {
			startGame();
			show.recorder.clear();

			socketA.fire('CLICK_CARD', { x: 99, y: 99 });

			expect(show.recorder.sent('CARD_OPENED')).toBe(false);
		});

		it('ignores a second click on the card that is already face up', () => {
			const cards = startGame();
			show.recorder.clear();

			socketA.fire('CLICK_CARD', cards[0].position);
			socketA.fire('CLICK_CARD', cards[0].position);

			expect(show.recorder.count('CARD_OPENED')).toBe(1);
		});

		it('ignores a click on an already-matched card', () => {
			const cards = startGame(2, 2, 5);
			const [first, second] = pairFor(cards, cards[0].icon);

			socketA.fire('CLICK_CARD', first.position);
			socketA.fire('CLICK_CARD', second.position);
			show.recorder.clear();

			socketA.fire('CLICK_CARD', first.position);

			expect(show.recorder.sent('CARD_OPENED')).toBe(false);
		});

		it('attributes the score to whoever clicked', () => {
			const cards = startGame();
			const [first, second] = pairFor(cards, cards[0].icon);
			const scored = vi.fn();
			show.eventbus.registerToEvent({ event: 'PLAYER_SCORED', listener: scored });

			socketB.fire('CLICK_CARD', first.position);
			socketB.fire('CLICK_CARD', second.position);

			expect(scored.mock.calls[0][0].payload.playerId).toBe(playerB);
		});
	});

	describe('ending a round', () => {
		/** Clear the whole board by matching every pair. */
		function clearBoard(cards: MemoryCard[], as: FakeSocket = socketA): void {
			const seen = new Set<string>();
			for (const card of cards) {
				if (seen.has(card.icon)) {
					continue;
				}
				seen.add(card.icon);
				const [first, second] = pairFor(cards, card.icon);
				as.fire('CLICK_CARD', first.position);
				as.fire('CLICK_CARD', second.position);
			}
		}

		it('moves to the pause phase when a round finishes with rounds left', () => {
			const cards = startGame(2, 2, 3);
			show.recorder.clear();

			clearBoard(cards);
			show.advance(10_000);

			expect(show.recorder.firstArgsOf('CHANGE_PHASE')).toEqual([MemoryPhase.PAUSE]);
		});

		it('finishes the game after the last round (regression: nothing listened to the finish event)', () => {
			const finished = vi.fn();
			show.eventbus.registerToEvent({
				event: 'FINISH_GAME_ANNOUNCE_WINNER',
				listener: finished,
			});

			const cards = startGame(2, 2, 1);
			clearBoard(cards);

			expect(finished).toHaveBeenCalledTimes(1);
		});

		it('plays exactly the number of rounds it was given', () => {
			const finished = vi.fn();
			show.eventbus.registerToEvent({
				event: 'FINISH_GAME_ANNOUNCE_WINNER',
				listener: finished,
			});

			let cards = startGame(2, 2, 2);
			clearBoard(cards);
			expect(finished, 'must not finish after round 1 of 2').not.toHaveBeenCalled();

			show.advance(10_000);
			show.recorder.clear();
			gm.fire('PLAY_NEXT_ROUND');
			cards = dealtCards();
			clearBoard(cards);

			expect(finished, 'must finish after round 2 of 2').toHaveBeenCalledTimes(1);
		});

		it('starts the background music a while after the game begins', () => {
			startGame();
			show.recorder.clear();

			show.advance(15_000);

			expect(show.recorder.firstArgsOf('SOUND_STARTED')).toEqual([
				GameMasterAudioType.GAME_MUSIC,
			]);
		});
	});
});
