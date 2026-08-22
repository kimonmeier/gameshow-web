import { EventBus } from '@danielemariani/ts-event-bus';
import { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';

/**
 * The in-process bus games use to talk to the show core and to each other.
 *
 * A game module should never reach into PlayerManager or another manager
 * directly - it dispatches one of these instead. That keeps a game's only
 * couplings its own socket events plus this declaration.
 */
export type EventDeclaration = {
	/** Hand control to whoever does not currently hold it. */
	SWAP_CONTROLS: undefined;
	/** The running game is over; work out the winner and credit show points. */
	FINISH_GAME_ANNOUNCE_WINNER: undefined;
	/** A game has begun. Advances the show's game counter. */
	GAME_STARTED: { gameId: GameId };
	/** A game has ended, however it ended. */
	GAME_ENDED: { gameId: GameId };
	/** A player earned points inside the running game. */
	PLAYER_SCORED: { playerId: PlayerId; points: number };
};

export type BrainBattleEventBus = EventBus<EventDeclaration>;
