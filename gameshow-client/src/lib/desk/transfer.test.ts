import { describe, expect, it } from 'vitest';
import { readTransfer, writeTransfer } from './transfer';

describe('Import und Export', () => {
	it('liest die eigene Datei wieder ein', () => {
		const text = writeTransfer(
			{ memory: { fields: [], settings: { rounds: 2 }, used: {}, problems: [] } },
			{ targetPoints: 9, twitch: 'kanal' },
		);
		expect(readTransfer(text)).toEqual({
			version: 2,
			show: { targetPoints: 9, twitch: 'kanal' },
			games: { memory: { rounds: 2 } },
		});
	});

	it('übernimmt Orte und Memory-Feld aus der früheren Web-Version', () => {
		const old = {
			version: 1,
			show: { pointsToWin: 5, streamerName: 'kanal', gamemasterCamLink: null },
			games: {
				kartenkunde: {
					roundsToWin: 4,
					questions: [{ id: 'x', question: 'Bern?', lat: 46.9, lng: 7.4 }],
				},
				memory: { columns: 6, rows: 4, rounds: 2 },
			},
		};
		expect(readTransfer(JSON.stringify(old)).games).toEqual({
			kartenkunde: {
				toWin: 4,
				places: [{ question: 'Bern?', location: { lat: 46.9, lng: 7.4 } }],
			},
			memory: { rounds: 2, grid: '6x4' },
		});
	});

	it('lehnt anderes verständlich ab', () => {
		expect(() => readTransfer('kein json')).toThrow(/nicht lesbar/);
		expect(() => readTransfer('[]')).toThrow(/keine Datei/);
		expect(() => readTransfer('{"version":3,"games":{}}')).toThrow(/neueren/);
	});
});
