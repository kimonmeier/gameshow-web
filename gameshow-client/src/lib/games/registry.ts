import type { GameId } from 'gameshow-lib/OpaqueTypes';
import type { ClientGameModule } from './types';

/**
 * Auto-discovers every `src/lib/games/<name>/module.ts`.
 *
 * Dropping a folder in adds the game to the gamemaster's picker, its tab strip,
 * the ingame screen router and the socket wiring - no central file to edit.
 */
const discovered = import.meta.glob<{ default: ClientGameModule }>('./*/module.ts', {
	eager: true,
});

function loadModules(): ClientGameModule[] {
	const modules = Object.entries(discovered).map(([path, loaded]) => {
		if (!loaded.default) {
			throw new Error(`${path} must have a default export of type ClientGameModule`);
		}
		return loaded.default;
	});

	const seen = new Set<GameId>();
	for (const module of modules) {
		if (seen.has(module.id)) {
			throw new Error(`Duplicate game module id: ${module.id}`);
		}
		seen.add(module.id);
	}

	return modules.sort((a, b) => {
		const byOrder = (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER);
		return byOrder !== 0 ? byOrder : a.displayName.localeCompare(b.displayName);
	});
}

export const gameModules: ClientGameModule[] = loadModules();

export function findGameModule(id: GameId): ClientGameModule | undefined {
	return gameModules.find((module) => module.id === id);
}

/** Throws when asked for a game that is not registered. */
export function requireGameModule(id: GameId): ClientGameModule {
	const module = findGameModule(id);

	if (!module) {
		throw new Error(
			`Unknown game "${id}". Known games: ${gameModules.map((m) => m.id).join(', ')}`,
		);
	}

	return module;
}

/** Games that contribute a tab to the gamemaster panel, in display order. */
export const gamesWithGamemasterTab = (): ClientGameModule[] =>
	gameModules.filter((module) => module.gamemasterTab != undefined);
