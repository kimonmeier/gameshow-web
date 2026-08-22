import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { MemoryGameManager } from './MemoryGameManager';
import { FakeSocket } from '$lib/testing/FakeSocket';
import {
	currentGamePhase,
	matchedCards,
	memoryAnzCol,
	memoryAnzRounds,
	memoryAnzRows,
	memorySlots,
	openCards,
	revealedIcons,
	roundsRemaining
} from './stores';
import { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
import type { MemoryCardSlot } from 'gameshow-lib/games/memory/MemoryCardSlot';
import type { MemoryIcon } from 'gameshow-lib/games/memory/MemoryIcon';

const CAT = 'mdi:cat' as MemoryIcon;
const DOG = 'mdi:dog' as MemoryIcon;

const SLOTS: MemoryCardSlot[] = [
	{ position: { x: 0, y: 0 }, label: 1 },
	{ position: { x: 1, y: 0 }, label: 2 },
	{ position: { x: 0, y: 1 }, label: 3 },
	{ position: { x: 1, y: 1 }, label: 4 }
];

function freshManager(): FakeSocket {
	openCards.set([]);
	matchedCards.set([]);
	revealedIcons.set({});
	memorySlots.set([]);

	const socket = new FakeSocket();
	new MemoryGameManager(socket.asAppSocket()).registerEvents();
	return socket;
}

describe('MemoryGameManager (client)', () => {
	let socket: FakeSocket;

	beforeEach(() => {
		socket = freshManager();
	});

	describe('keeping the solution secret', () => {
		it('learns no icons from the deal', () => {
			socket.receive('NEW_CARDS_SELECTED', SLOTS);

			// Regression: the board used to be broadcast with every icon attached,
			// so any player could read the whole solution from the console.
			expect(get(revealedIcons)).toEqual({});
		});

		it('stores the board layout without icons', () => {
			socket.receive('NEW_CARDS_SELECTED', SLOTS);

			expect(get(memorySlots)).toEqual(SLOTS);
			expect(JSON.stringify(get(memorySlots))).not.toContain('mdi:');
		});

		it('learns an icon only when its card is turned over', () => {
			socket.receive('NEW_CARDS_SELECTED', SLOTS);
			socket.receive('CARD_OPENED', { x: 0, y: 0 }, CAT);

			expect(get(revealedIcons)).toEqual({ '0,0': CAT });
		});

		it('never holds an icon for a card that was never revealed', () => {
			socket.receive('NEW_CARDS_SELECTED', SLOTS);
			socket.receive('CARD_OPENED', { x: 1, y: 1 }, DOG);

			const known = Object.keys(get(revealedIcons));
			expect(known).toEqual(['1,1']);
			expect(known).not.toContain('0,0');
		});

		it('forgets every icon when a new board is dealt', () => {
			socket.receive('NEW_CARDS_SELECTED', SLOTS);
			socket.receive('CARD_OPENED', { x: 0, y: 0 }, CAT);

			socket.receive('NEW_CARDS_SELECTED', SLOTS);

			expect(get(revealedIcons)).toEqual({});
		});
	});

	describe('open cards', () => {
		it('tracks a card opening', () => {
			socket.receive('CARD_OPENED', { x: 1, y: 2 }, CAT);

			expect(get(openCards)).toEqual([{ x: 1, y: 2 }]);
		});

		it('closes exactly the card it was told to close', () => {
			socket.receive('CARD_OPENED', { x: 1, y: 2 }, CAT);
			socket.receive('CARD_OPENED', { x: 3, y: 4 }, DOG);

			socket.receive('CARD_CLOSED', { x: 1, y: 2 });

			expect(get(openCards)).toEqual([{ x: 3, y: 4 }]);
		});

		it('leaves cards sharing a column alone (regression: && closed the whole column)', () => {
			socket.receive('CARD_OPENED', { x: 2, y: 3 }, CAT);
			socket.receive('CARD_OPENED', { x: 2, y: 7 }, DOG);

			socket.receive('CARD_CLOSED', { x: 2, y: 3 });

			expect(get(openCards)).toEqual([{ x: 2, y: 7 }]);
		});

		it('leaves cards sharing a row alone (regression: && closed the whole row)', () => {
			socket.receive('CARD_OPENED', { x: 2, y: 3 }, CAT);
			socket.receive('CARD_OPENED', { x: 5, y: 3 }, DOG);

			socket.receive('CARD_CLOSED', { x: 2, y: 3 });

			expect(get(openCards)).toEqual([{ x: 5, y: 3 }]);
		});
	});

	describe('matching', () => {
		it('settles both cards of a matched pair', () => {
			socket.receive(
				'CARDS_MATCHED',
				[
					{ x: 0, y: 0 },
					{ x: 1, y: 0 }
				],
				CAT,
				'p1'
			);

			expect(get(matchedCards)).toEqual([
				{ x: 0, y: 0 },
				{ x: 1, y: 0 }
			]);
		});

		it('reveals the matched icon for both positions', () => {
			socket.receive(
				'CARDS_MATCHED',
				[
					{ x: 0, y: 0 },
					{ x: 1, y: 0 }
				],
				CAT,
				'p1'
			);

			expect(get(revealedIcons)).toEqual({ '0,0': CAT, '1,0': CAT });
		});

		it('does not record the same pair twice', () => {
			const pair = [
				{ x: 0, y: 0 },
				{ x: 1, y: 0 }
			];
			socket.receive('CARDS_MATCHED', pair, CAT, 'p1');
			socket.receive('CARDS_MATCHED', pair, CAT, 'p1');

			expect(get(matchedCards)).toHaveLength(2);
		});
	});

	describe('board setup', () => {
		it('stores the grid layout the server dealt', () => {
			socket.receive('START_MEMORY', { anzCol: 6, anzRows: 4 }, 3);

			expect(get(memoryAnzCol)).toBe(6);
			expect(get(memoryAnzRows)).toBe(4);
		});

		it('uses the round count the server sent rather than a fixed guess', () => {
			socket.receive('START_MEMORY', { anzCol: 2, anzRows: 2 }, 7);

			expect(get(memoryAnzRounds)).toBe(7);
			expect(get(roundsRemaining)).toBe(7);
		});

		it('tracks how many rounds are left after a board is cleared', () => {
			socket.receive('START_MEMORY', { anzCol: 2, anzRows: 2 }, 3);
			socket.receive('ROUND_CLEARED', 2);

			expect(get(roundsRemaining)).toBe(2);
		});

		it('clears the previous board when a new round is dealt', () => {
			socket.receive('CARD_OPENED', { x: 0, y: 0 }, CAT);
			socket.receive(
				'CARDS_MATCHED',
				[
					{ x: 0, y: 0 },
					{ x: 1, y: 0 }
				],
				CAT,
				'p1'
			);

			socket.receive('NEW_CARDS_SELECTED', SLOTS);

			// Regression: without this reset every card of the finished round stayed
			// flipped open, leaving the board stuck and unplayable.
			expect(get(openCards)).toEqual([]);
			expect(get(matchedCards)).toEqual([]);
			expect(get(memorySlots)).toEqual(SLOTS);
		});

		it('follows the phase the server sets', () => {
			socket.receive('CHANGE_PHASE', MemoryPhase.PAUSE);

			expect(get(currentGamePhase)).toBe(MemoryPhase.PAUSE);
		});
	});

	describe('snapshot restore', () => {
		const SNAPSHOT = {
			layout: { anzCol: 2, anzRows: 2 },
			roundsRemaining: 2,
			cards: [
				{ position: { x: 0, y: 0 }, label: 1, icon: CAT, matched: true },
				{ position: { x: 1, y: 0 }, label: 2, icon: CAT, matched: true },
				{ position: { x: 0, y: 1 }, label: 3, matched: false },
				{ position: { x: 1, y: 1 }, label: 4, matched: false }
			]
		};

		let manager: MemoryGameManager;

		beforeEach(() => {
			const fresh = new FakeSocket();
			manager = new MemoryGameManager(fresh.asAppSocket());
			manager.registerEvents();
			openCards.set([]);
			matchedCards.set([]);
			revealedIcons.set({});
		});

		it('restores the grid and labels', () => {
			manager.applySnapshot!(SNAPSHOT);

			expect(get(memoryAnzCol)).toBe(2);
			expect(get(memorySlots).map((slot) => slot.label)).toEqual([1, 2, 3, 4]);
		});

		it('restores only the icons the server disclosed', () => {
			manager.applySnapshot!(SNAPSHOT);

			expect(get(revealedIcons)).toEqual({ '0,0': CAT, '1,0': CAT });
		});

		it('marks the matched pair as settled', () => {
			manager.applySnapshot!(SNAPSHOT);

			expect(get(matchedCards)).toEqual([
				{ x: 0, y: 0 },
				{ x: 1, y: 0 }
			]);
		});

		it('leaves face-down cards without an icon', () => {
			manager.applySnapshot!(SNAPSHOT);

			const icons = get(revealedIcons);
			expect(icons['0,1']).toBeUndefined();
			expect(icons['1,1']).toBeUndefined();
		});
	});
});
