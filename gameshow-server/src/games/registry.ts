import { GameId } from 'gameshow-lib/OpaqueTypes';
import { ServerGameModule } from '../core/GameContext';
import memoryModule from './memory/module';
import kartenkundeModule from './kartenkunde/module';

/**
 * Every game the show can run.
 *
 * This list is the only place core code learns that a game exists. To add one,
 * write `games/<name>/module.ts` and add it here - nothing else in core/
 * should need touching.
 */
export const serverGameModules: ServerGameModule[] = [memoryModule, kartenkundeModule];

export function findGameModule(id: GameId): ServerGameModule | undefined {
	return serverGameModules.find((module) => module.id === id);
}

/** Fails fast on a duplicate id, which would otherwise shadow silently. */
export function assertUniqueGameIds(modules: ServerGameModule[] = serverGameModules): void {
	const seen = new Set<GameId>();

	for (const module of modules) {
		if (seen.has(module.id)) {
			throw new Error(`Duplicate game module id: ${module.id}`);
		}
		seen.add(module.id);
	}
}
