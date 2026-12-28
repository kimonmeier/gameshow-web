import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { applySettings, parseSettingsFile } from './SettingsImport';
import { collectSettings, serializeSettings } from './SettingsExport';
import { gameMasterStreamerName, gamemasterCamLink } from '$stores/GameStore';
import { pointsToWin } from '$stores/gamemaster/ShowSettingsStore';
import { memoryAnzCol, memoryAnzRounds, memoryAnzRows } from '$games/memory/stores';
import { kartenkundePointsToWin, kartenkundeQuestions } from '$games/kartenkunde/stores';

/** A complete, valid file, as `collectSettings` would have written it. */
function validFile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		version: 1,
		exportedAt: '2026-08-24T18:30:00.000Z',
		show: { pointsToWin: 9, streamerName: 'Someone', gamemasterCamLink: null },
		games: {
			memory: { columns: 8, rows: 2, rounds: 5 },
			kartenkunde: {
				roundsToWin: 4,
				questions: [{ id: 'a', question: 'Wo liegt Bern?', lat: 46.95, lng: 7.44 }]
			}
		},
		...overrides
	};
}

beforeEach(() => {
	pointsToWin.set(5);
	gameMasterStreamerName.set('LH_Lucky');
	gamemasterCamLink.set(null);
	memoryAnzCol.set(6);
	memoryAnzRows.set(4);
	memoryAnzRounds.set(3);
	kartenkundePointsToWin.set(3);
	kartenkundeQuestions.set([]);
});

describe('parseSettingsFile', () => {
	it('rejects empty input', () => {
		expect(parseSettingsFile('   ')).toMatchObject({ ok: false });
	});

	it('rejects text that is not JSON', () => {
		expect(parseSettingsFile('not json')).toMatchObject({ ok: false });
	});

	it('rejects JSON that is not an object', () => {
		expect(parseSettingsFile('[1, 2]')).toMatchObject({ ok: false });
	});

	it('rejects a file without a version', () => {
		expect(parseSettingsFile('{"show":{}}')).toMatchObject({ ok: false });
	});

	it('rejects a version it does not know', () => {
		const result = parseSettingsFile(JSON.stringify(validFile({ version: 99 })));

		expect(result).toMatchObject({ ok: false });
		expect(result.ok === false && result.error).toContain('99');
	});

	it('accepts a file it wrote itself', () => {
		expect(parseSettingsFile(serializeSettings(collectSettings()))).toMatchObject({ ok: true });
	});
});

describe('applySettings', () => {
	it('writes every value into its store', () => {
		applySettings(validFile());

		expect(get(pointsToWin)).toBe(9);
		expect(get(gameMasterStreamerName)).toBe('Someone');
		expect(get(memoryAnzCol)).toBe(8);
		expect(get(memoryAnzRows)).toBe(2);
		expect(get(memoryAnzRounds)).toBe(5);
		expect(get(kartenkundePointsToWin)).toBe(4);
		expect(get(kartenkundeQuestions)).toEqual([
			{ id: 'a', question: 'Wo liegt Bern?', location: { lat: 46.95, lng: 7.44 } }
		]);
	});

	it('round-trips an export without changing anything', () => {
		memoryAnzCol.set(7);
		kartenkundeQuestions.set([
			{ id: 'x', question: 'Wo liegt Rom?', location: { lat: 41.9, lng: 12.5 } }
		]);
		const before = collectSettings();

		applySettings(JSON.parse(serializeSettings(before)));

		expect(collectSettings().games).toEqual(before.games);
		expect(collectSettings().show).toEqual(before.show);
	});

	it('keeps the good values when one field is broken', () => {
		const report = applySettings(
			validFile({
				games: {
					memory: { columns: 8, rows: 'zwei', rounds: 5 },
					kartenkunde: { roundsToWin: 4, questions: [] }
				}
			})
		);

		expect(get(memoryAnzCol)).toBe(8);
		expect(get(memoryAnzRounds)).toBe(5);
		expect(get(memoryAnzRows)).toBe(4);
		expect(report.warnings.some((line) => line.includes('Reihen'))).toBe(true);
	});

	it('skips a question that is missing coordinates', () => {
		const report = applySettings(
			validFile({
				games: {
					memory: { columns: 8, rows: 2, rounds: 5 },
					kartenkunde: {
						roundsToWin: 4,
						questions: [
							{ id: 'a', question: 'Ohne Ort' },
							{ id: 'b', question: 'Wo liegt Rom?', lat: 41.9, lng: 12.5 }
						]
					}
				}
			})
		);

		expect(get(kartenkundeQuestions)).toHaveLength(1);
		expect(get(kartenkundeQuestions)[0].id).toBe('b');
		expect(report.warnings.some((line) => line.includes('Frage 1'))).toBe(true);
	});

	it('skips a location that is off the map', () => {
		applySettings(
			validFile({
				games: {
					memory: { columns: 8, rows: 2, rounds: 5 },
					kartenkunde: {
						roundsToWin: 4,
						questions: [{ id: 'a', question: 'Nordpol plus', lat: 120, lng: 0 }]
					}
				}
			})
		);

		expect(get(kartenkundeQuestions)).toEqual([]);
	});

	it('gives duplicate question ids a fresh one, so the table stays keyed', () => {
		applySettings(
			validFile({
				games: {
					memory: { columns: 8, rows: 2, rounds: 5 },
					kartenkunde: {
						roundsToWin: 4,
						questions: [
							{ id: 'same', question: 'Erste', lat: 1, lng: 1 },
							{ id: 'same', question: 'Zweite', lat: 2, lng: 2 }
						]
					}
				}
			})
		);

		const [first, second] = get(kartenkundeQuestions);

		expect(get(kartenkundeQuestions)).toHaveLength(2);
		expect(first.id).not.toBe(second.id);
	});

	it('reports an unknown game rather than failing the import', () => {
		const report = applySettings(
			validFile({ games: { memory: { columns: 8, rows: 2, rounds: 5 }, tetris: {} } })
		);

		expect(get(memoryAnzCol)).toBe(8);
		expect(report.warnings.some((line) => line.includes('tetris'))).toBe(true);
	});

	it('leaves a game out of the file untouched and says so', () => {
		const report = applySettings(
			validFile({ games: { memory: { columns: 8, rows: 2, rounds: 5 } } })
		);

		expect(get(kartenkundePointsToWin)).toBe(3);
		expect(report.warnings.some((line) => line.includes('Kartenkunde'))).toBe(true);
	});

	it('takes a cam link out of the file, null included', () => {
		gamemasterCamLink.set('https://vdo.ninja/?view=old');

		applySettings(validFile());

		expect(get(gamemasterCamLink)).toBeNull();
	});

	it('keeps the show section usable when it is missing entirely', () => {
		const report = applySettings(validFile({ show: undefined }));

		expect(get(pointsToWin)).toBe(5);
		expect(get(memoryAnzCol)).toBe(8);
		expect(report.warnings.some((line) => line.includes('show'))).toBe(true);
	});
});
