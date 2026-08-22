import { asGameId } from 'gameshow-lib/OpaqueTypes';
import { GameContext, ServerGameModule } from '../../core/GameContext';
import { KartenkundeGameManager } from './KartenkundeGameManager';

const kartenkundeModule: ServerGameModule = {
	id: asGameId('kartenkunde'),
	displayName: 'Kartenkunde',
	create: (context: GameContext) => new KartenkundeGameManager(context),
};

export default kartenkundeModule;
