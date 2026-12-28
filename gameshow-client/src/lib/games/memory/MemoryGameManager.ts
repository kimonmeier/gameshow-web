import { get } from 'svelte/store';
import { BasicGameManager } from '$services/games/BaiscGameManager';
import type { Socket } from 'socket.io-client';
import type { MemoryServerToClientEvents } from 'gameshow-lib/games/memory/MemoryServerToClientEvents';
import type { MemoryClientToServerEvents } from 'gameshow-lib/games/memory/MemoryClientToServerEvents';
import type { MemoryCardPosition } from 'gameshow-lib/games/memory/MemoryCardPosition';
import type { MemoryIcon } from 'gameshow-lib/games/memory/MemoryIcon';
import { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
import {
	currentGamePhase,
	matchedCards,
	memoryAnzCol,
	memoryAnzRounds,
	memoryAnzRows,
	memorySlots,
	openCards,
	positionKey,
	revealedIcons,
	roundsRemaining,
	samePosition
} from './stores';

/** Mirror of the server's memory snapshot shape. */
type MemorySnapshot = {
	layout: { anzCol: number; anzRows: number };
	roundsRemaining: number;
	cards: {
		position: MemoryCardPosition;
		label: number;
		icon?: MemoryIcon;
		matched: boolean;
	}[];
};

type MemorySocket = Socket<MemoryServerToClientEvents, MemoryClientToServerEvents>;

export class MemoryGameManager extends BasicGameManager {
	public registerEvents(): void {
		(this.Socket as MemorySocket)
			.on('START_MEMORY', (layout, rounds) => {
				memoryAnzCol.set(layout.anzCol);
				memoryAnzRows.set(layout.anzRows);
				// Use the round count the gamemaster actually configured rather
				// than a hard-coded guess.
				memoryAnzRounds.set(rounds);
				roundsRemaining.set(rounds);
				this.resetBoardState();
			})
			.on('CARD_OPENED', (position, icon) => {
				// The icon arrives with the reveal, so the client never holds an
				// icon for a card that is still face down.
				revealedIcons.update((icons) => ({ ...icons, [positionKey(position)]: icon }));
				openCards.update((cards) => [...cards, position]);
			})
			.on('CARD_CLOSED', (position) => {
				openCards.update((cards) => cards.filter((card) => !samePosition(card, position)));
			})
			.on('CARDS_MATCHED', (positions, icon) => {
				revealedIcons.update((icons) => {
					const next = { ...icons };
					positions.forEach((position) => (next[positionKey(position)] = icon));
					return next;
				});

				// Matched pairs stay face up for the rest of the round.
				matchedCards.update((cards) => [
					...cards,
					...positions.filter((position) => !cards.some((card) => samePosition(card, position)))
				]);
			})
			.on('NEW_CARDS_SELECTED', (slots) => {
				// A fresh deal must clear the previous round, otherwise every card
				// from the last board stays flipped open on the new one.
				this.resetBoardState();
				memorySlots.set(slots);
			})
			.on('ROUND_CLEARED', (remaining) => {
				roundsRemaining.set(remaining);
			})
			.on('CHANGE_PHASE', (phase) => {
				currentGamePhase.set(phase);
			});
	}

	/** Clears everything that belongs to a single board. */
	private resetBoardState(): void {
		openCards.set([]);
		matchedCards.set([]);
		revealedIcons.set({});
		currentGamePhase.set(MemoryPhase.PICKING);
	}

	/**
	 * Rebuild the board from a STATE_SYNC slice after a reconnect.
	 *
	 * Cards the player has not earned the right to see arrive without an icon,
	 * so a returning client cannot learn more than it knew before the drop.
	 */
	public applySnapshot(snapshot: unknown): void {
		const state = snapshot as MemorySnapshot;

		memoryAnzCol.set(state.layout.anzCol);
		memoryAnzRows.set(state.layout.anzRows);
		memoryAnzRounds.set(state.roundsRemaining);
		roundsRemaining.set(state.roundsRemaining);

		memorySlots.set(
			state.cards.map((card) => ({ position: card.position, label: card.label }))
		);

		const icons: Record<string, MemoryIcon> = {};
		state.cards
			.filter((card) => card.icon != undefined)
			.forEach((card) => (icons[positionKey(card.position)] = card.icon as MemoryIcon));
		revealedIcons.set(icons);

		openCards.set(
			state.cards.filter((card) => card.icon != undefined).map((card) => card.position)
		);

		matchedCards.set(state.cards.filter((card) => card.matched).map((card) => card.position));
	}

	public startGameAsGamemaster(): void {
		this.Socket.emit(
			'START_MEMORY',
			{ anzCol: get(memoryAnzCol), anzRows: get(memoryAnzRows) },
			get(memoryAnzRounds)
		);
	}

	/** Deal the next board. Used by the gamemaster panel and expert controls. */
	public playNextRound(): void {
		this.Socket.emit('PLAY_NEXT_ROUND');
	}
}
