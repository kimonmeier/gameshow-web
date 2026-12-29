import type { GameSettings } from 'gameshow-lib/protocol';

type Settings = Record<string, unknown>;
export interface TransferFile {
	version: 2;
	games: Record<string, Settings>;
	show?: { targetPoints?: number; twitch?: string };
}

const isObject = (value: unknown): value is Record<string, any> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Dateien aus der früheren Web-Version (Version 1) mit Orten und Memory-Feld. */
function fromVersion1(file: Record<string, any>): TransferFile {
	const games: TransferFile['games'] = {};
	const { kartenkunde, memory } = isObject(file.games) ? file.games : {};

	if (isObject(kartenkunde)) {
		games.kartenkunde = {
			...(Number.isInteger(kartenkunde.roundsToWin) && { toWin: kartenkunde.roundsToWin }),
			...(Array.isArray(kartenkunde.questions) && {
				places: kartenkunde.questions.filter(isObject).map(({ question, lat, lng }) => ({
					question,
					location: { lat, lng },
				})),
			}),
		};
	}
	if (isObject(memory)) {
		const grid = `${memory.columns}x${memory.rows}`;
		games.memory = {
			...(memory.rounds >= 1 && memory.rounds <= 3 && { rounds: memory.rounds }),
			...(['4x3', '5x4', '6x4', '8x4', '7x6'].includes(grid) && { grid }),
		};
	}
	return {
		version: 2,
		games,
		show: { targetPoints: file.show?.pointsToWin, twitch: file.show?.streamerName },
	};
}

export function readTransfer(text: string): TransferFile {
	let file: unknown;
	try {
		file = JSON.parse(text);
	} catch {
		throw new Error('Die Datei ist nicht lesbar.');
	}
	if (!isObject(file) || !isObject(file.games)) {
		throw new Error('Das ist keine Datei mit Einstellungen der Gameshow.');
	}
	if (file.version === 1) return fromVersion1(file);
	if (file.version !== 2) throw new Error('Die Datei stammt aus einer neueren Version.');
	return file as unknown as TransferFile;
}

export const writeTransfer = (
	games: Record<string, GameSettings>,
	show: TransferFile['show'],
): string =>
	JSON.stringify(
		{
			version: 2,
			show,
			games: Object.fromEntries(Object.entries(games).map(([id, { settings }]) => [id, settings])),
		} satisfies TransferFile,
		null,
		'\t',
	);
