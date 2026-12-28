import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { AppSocket } from './App';

export interface BasicManager {
	registerSocket: (socket: AppSocket, uuid: PlayerId) => void;
	unregisterSocket: (Socket: AppSocket, uuid: PlayerId) => void;
}
