import { asGameId } from 'gameshow-lib/OpaqueTypes';
import App from '$services/GameManager';
import type { KartenkundeGameManager } from './KartenkundeGameManager';

export const KARTENKUNDE_ID = asGameId('kartenkunde');

/** The live Kartenkunde manager, for this game's components. */
export function kartenkunde(): KartenkundeGameManager {
	return App.getInstance().managerFor<KartenkundeGameManager>(KARTENKUNDE_ID);
}
