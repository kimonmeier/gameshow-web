import type { PlayerId } from 'gameshow-lib/OpaqueTypes';

export interface PlayerModel {
	id: PlayerId;
	name: string;
	link: string;
}
