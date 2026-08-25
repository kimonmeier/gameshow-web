import { asGameId } from 'gameshow-lib/OpaqueTypes';
import { GameLayout } from 'gameshow-lib/enum/GameLayout';
import type { ClientGameModule } from '../types';
import type { AppSocket } from '$services/GameManager';
import KartenkundeGame from './KartenkundeGame.svelte';
import KartenkundeControl from './KartenkundeControl.svelte';
import KartenkundeTab from './KartenkundeTab.svelte';
import { KartenkundeGameManager } from './KartenkundeGameManager';
import { kartenkundeSettings } from './settings';

const kartenkundeModule: ClientGameModule = {
	id: asGameId('kartenkunde'),
	displayName: 'Kartenkunde',
	order: 20,
	screen: KartenkundeGame,
	control: KartenkundeControl,
	gamemasterTab: KartenkundeTab,
	settings: kartenkundeSettings,
	pointLayout: GameLayout.POINTS_MAX,
	maxPoints: 3,
	createManager: (socket: AppSocket) => new KartenkundeGameManager(socket)
};

export default kartenkundeModule;
