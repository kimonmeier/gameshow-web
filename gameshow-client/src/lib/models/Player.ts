import type { PlayerId } from 'gameshow-lib/OpaqueTypes';
import type { PlayerColorIndex } from 'gameshow-lib/PlayerColor';

export interface PlayerModel {
	id: PlayerId;
	name: string;
	link: string;
	/** Colour slot assigned by the server, stable for the whole show. */
	colorIndex: PlayerColorIndex;
}
