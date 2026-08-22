import { asGameId } from 'gameshow-lib/OpaqueTypes';
import { GameContext, ServerGameModule } from '../../core/GameContext';
import { MemoryGameManager } from './MemoryGameManager';

/**
 * Everything the show needs to know about Memory.
 *
 * Adding a game means writing a file like this and listing it in
 * `games/registry.ts`. Nothing in core/ mentions Memory by name.
 */
const memoryModule: ServerGameModule = {
	id: asGameId('memory'),
	displayName: 'Memory',
	create: (context: GameContext) => new MemoryGameManager(context),
};

export default memoryModule;
