import type { MemoryPhase } from './MemoryPhase';
import type { MemoryCardSlot } from './MemoryCardSlot';
import type { MemoryCardPosition } from './MemoryCardPosition';
import type { MemoryIcon } from './MemoryIcon';
import type { PlayerId } from '../../OpaqueTypes';

/// These events are send by the server and executed on the client
export interface MemoryServerToClientEvents {
	/// A card was turned over. The icon travels with the reveal rather than
	/// with the deal, so a client only ever learns what is already on screen.
	/// @param position - Which card was turned
	/// @param icon - The icon now visible to everyone
	CARD_OPENED: (position: MemoryCardPosition, icon: MemoryIcon) => void;

	CARD_CLOSED: (position: MemoryCardPosition) => void;

	/// A pair was matched and stays face up for the rest of the round.
	/// Without this the client cannot tell a match from two cards that merely
	/// happen to be open, so matched pairs never settle into their final state.
	/// @param positions - The two positions that were matched
	/// @param icon - The icon they share
	/// @param playerId - Who found the pair
	CARDS_MATCHED: (
		positions: MemoryCardPosition[],
		icon: MemoryIcon,
		playerId: PlayerId,
	) => void;

	/// Every pair on the board has been found.
	/// @param roundsRemaining - Rounds still to play after this one
	ROUND_CLEARED: (roundsRemaining: number) => void;

	/// A fresh board was dealt. Carries positions and face-down labels only -
	/// sending icons here would hand every player the whole solution.
	/// @param slots - Where the cards are, and what number each shows
	NEW_CARDS_SELECTED: (slots: MemoryCardSlot[]) => void;

	CHANGE_PHASE: (phase: MemoryPhase) => void;

	/// @param gridLayout - Board dimensions
	/// @param rounds - How many rounds this game runs for
	START_MEMORY: (gridLayout: { anzCol: number; anzRows: number }, rounds: number) => void;
}
