import { asGameId } from 'gameshow-lib/OpaqueTypes';
import { GameLayout } from 'gameshow-lib/enum/GameLayout';
import type { ClientGameModule } from '../types';
import type { AppSocket } from '$services/GameManager';
import MemoryGame from './MemoryGame.svelte';
import MemoryTab from './MemoryTab.svelte';
import { MemoryGameManager } from './MemoryGameManager';
import { memorySettings } from './settings';

const memoryModule: ClientGameModule = {
	id: asGameId('memory'),
	displayName: 'Memory',
	order: 10,
	screen: MemoryGame,
	gamemasterTab: MemoryTab,
	settings: memorySettings,
	pointLayout: GameLayout.POINTS_COUNT,
	createManager: (socket: AppSocket) => new MemoryGameManager(socket)
};

export default memoryModule;
