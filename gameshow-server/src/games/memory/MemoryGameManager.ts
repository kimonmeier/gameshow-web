import { BasicGameManager } from '../BaiscGameManager';
import { MemoryCard } from 'gameshow-lib/games/memory/MemoryCard';
import { MemoryClientToServerEvents } from 'gameshow-lib/games/memory/MemoryClientToServerEvents';
import { MemoryServerToClientEvents } from 'gameshow-lib/games/memory/MemoryServerToClientEvents';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { MemoryIcon } from 'gameshow-lib/games/memory/MemoryIcon';
import { Socket } from 'socket.io';
import ArrayHelper from 'gameshow-lib/helper/ArrayHelper';
import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';
import { AvailableIcons } from './AvailableIcons';
import { MemoryCardPosition } from 'gameshow-lib/games/memory/MemoryCardPosition';
import { MemoryCardSlot } from 'gameshow-lib/games/memory/MemoryCardSlot';
import { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
import { AppSocket } from '../../core/App';
import { GameContext } from '../../core/GameContext';

type MemorySocket = Socket<MemoryClientToServerEvents, MemoryServerToClientEvents, {}, {}>;
type GridLayout = { anzRows: number; anzCol: number };

/** What a reconnecting client needs to redraw the board. */
export type MemorySnapshot = {
	layout: GridLayout;
	roundsRemaining: number;
	cards: {
		position: MemoryCardPosition;
		label: number;
		/** Only set for cards the player is allowed to see. */
		icon?: MemoryIcon;
		matched: boolean;
	}[];
};

/** Time the two mismatched cards stay visible before flipping back. */
const CARD_REVEAL_MS = 2_000;
/** Delay between clearing the board and moving to the pause phase. */
const ROUND_END_MS = 10_000;
/** Delay before the background music kicks in after the game starts. */
const MUSIC_START_MS = 15_000;

export class MemoryGameManager extends BasicGameManager {
	private roundsToPlay: number = 0;
	private cards: MemoryCard[] = [];
	private guessedCards: MemoryCard[] = [];
	private openCard?: MemoryCard;
	private layout?: GridLayout;

	public registerSocket(socket: MemorySocket, uuid: PlayerId) {
		const gm = this.gamemasterGuard(socket as unknown as AppSocket);

		socket
			.on('START_MEMORY', gm('START_MEMORY', (layout, rounds) => this.startGame(layout, rounds)))
			// Player-initiated: whoever holds control picks the cards.
			.on('CLICK_CARD', (position) => this.handlePlayerClick(uuid, position))
			.on('PLAY_NEXT_ROUND', gm('PLAY_NEXT_ROUND', () => this.playNextRound()));
	}

	public unregisterSocket(Socket: AppSocket, uuid: PlayerId) {}

	/**
	 * Enough for a reconnecting client to redraw the board. Icons of cards
	 * that are still face down are deliberately withheld.
	 */
	public getSnapshot(): MemorySnapshot | undefined {
		if (!this.layout) {
			return undefined;
		}

		const revealed = new Set<MemoryCard>([...this.guessedCards]);
		if (this.openCard) {
			revealed.add(this.openCard);
		}

		return {
			layout: this.layout,
			roundsRemaining: this.roundsToPlay,
			cards: this.cards.map((card, index) => ({
				position: card.position,
				label: index + 1,
				icon: revealed.has(card) ? card.icon : undefined,
				matched: this.guessedCards.includes(card),
			})),
		};
	}

	private startGame(gridLayout: GridLayout, rounds: number): void {
		this.roundsToPlay = rounds;
		this.layout = gridLayout;
		this.calculateCards();

		this.eventbus.dispatch({
			event: { type: 'GAME_STARTED', payload: { gameId: this.ctx.id } },
		});

		this.sendMessage('START_MEMORY', gridLayout, rounds);
		this.sendMessage('NEW_CARDS_SELECTED', this.dealtSlots());

		this.clock.after(MUSIC_START_MS, () =>
			this.sendMessage('SOUND_STARTED', GameMasterAudioType.GAME_MUSIC),
		);
	}

	private playNextRound(): void {
		this.calculateCards();

		this.sendMessage('NEW_CARDS_SELECTED', this.dealtSlots());
		this.sendMessage('CHANGE_PHASE', MemoryPhase.PICKING);
	}

	private handlePlayerClick(uuid: PlayerId, position: MemoryCardPosition): void {
		// The client only disables the buttons; without this check anyone could
		// emit CLICK_CARD from a console and play on their opponent's turn.
		if (!this.players.hasControl(uuid)) {
			return;
		}

		const currentCard = this.cards.find(
			(x) => x.position.x == position.x && x.position.y == position.y,
		);

		// A click on a position that holds no card, on an already-matched card,
		// or on the card that is currently face up is a no-op rather than a crash.
		if (!currentCard) {
			return;
		}

		if (this.guessedCards.includes(currentCard) || this.openCard === currentCard) {
			return;
		}

		this.sendMessage('CARD_OPENED', position, currentCard.icon);

		if (!this.openCard) {
			this.openCard = currentCard;
			return;
		}

		const newlyOpenedCard = currentCard;

		if (this.openCard.icon != newlyOpenedCard.icon) {
			const lastCard = this.openCard;
			this.openCard = undefined;

			this.eventbus.dispatch({
				event: { type: 'SWAP_CONTROLS', payload: undefined },
			});

			this.clock.after(CARD_REVEAL_MS, () => {
				this.sendMessage('CARD_CLOSED', lastCard.position);
				this.sendMessage('CARD_CLOSED', newlyOpenedCard.position);
			});
			return;
		}

		this.sendMessage('SOUND_STARTED', GameMasterAudioType.SUCCESS_SOUND);
		this.sendMessage(
			'CARDS_MATCHED',
			[this.openCard.position, newlyOpenedCard.position],
			newlyOpenedCard.icon,
			uuid,
		);

		this.guessedCards.push(this.openCard, newlyOpenedCard);

		this.eventbus.dispatch({
			event: { type: 'PLAYER_SCORED', payload: { playerId: uuid, points: 1 } },
		});

		this.openCard = undefined;

		if (this.guessedCards.length != this.cards.length) {
			return;
		}

		this.roundsToPlay -= 1;
		this.sendMessage('ROUND_CLEARED', Math.max(this.roundsToPlay, 0));

		if (this.roundsToPlay <= 0) {
			this.eventbus.dispatch({
				event: {
					type: 'FINISH_GAME_ANNOUNCE_WINNER',
					payload: undefined,
				},
			});
			return;
		}

		this.clock.after(ROUND_END_MS, () => {
			this.sendMessage('CHANGE_PHASE', MemoryPhase.PAUSE);
		});
	}

	/**
	 * The board as clients may see it: positions and face-down labels, never
	 * the icons. Those are only sent when a card is actually turned over.
	 */
	private dealtSlots(): MemoryCardSlot[] {
		return this.cards.map((card, index) => ({
			position: card.position,
			label: index + 1,
		}));
	}

	/**
	 * Deals a fresh board: one icon per pair, every icon used exactly twice,
	 * shuffled across the whole grid.
	 */
	private calculateCards(): void {
		if (!this.layout) {
			throw new Error('calculateCards called before the grid layout was set');
		}

		const { anzRows, anzCol } = this.layout;
		const totalCards = anzRows * anzCol;

		if (totalCards <= 0 || totalCards % 2 !== 0) {
			throw new Error(
				`A memory grid needs an even number of cards, got ${anzCol}x${anzRows}=${totalCards}`,
			);
		}

		const pairCount = totalCards / 2;

		if (pairCount > AvailableIcons.length) {
			throw new Error(
				`Grid needs ${pairCount} distinct icons but only ${AvailableIcons.length} are available`,
			);
		}

		// shuffleArray mutates, so hand it a copy - AvailableIcons is a module-level const.
		const chosenIcons: MemoryIcon[] = ArrayHelper.shuffleArray([...AvailableIcons]).slice(
			0,
			pairCount,
		);

		const deck: MemoryIcon[] = ArrayHelper.shuffleArray(
			chosenIcons.flatMap((icon) => [icon, icon]),
		);

		const positions: MemoryCardPosition[] = [];
		for (let x = 0; x < anzCol; x++) {
			for (let y = 0; y < anzRows; y++) {
				positions.push({ x, y });
			}
		}

		this.cards = positions.map((position, index) => ({
			icon: deck[index],
			position,
		}));
		this.guessedCards = [];
		this.openCard = undefined;
	}
}
