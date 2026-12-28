import { beforeEach, describe, expect, it } from 'vitest';
import {
	SETTINGS_EXPORT_VERSION,
	collectSettings,
	describeSettings,
	serializeSettings,
	settingsFileName
} from './SettingsExport';
import { gameMasterStreamerName, gamemasterCamLink } from '$stores/GameStore';
import { pointsToWin } from '$stores/gamemaster/ShowSettingsStore';
import { memoryAnzCol, memoryAnzRounds, memoryAnzRows } from '$games/memory/stores';
import { kartenkundePointsToWin, kartenkundeQuestions } from '$games/kartenkunde/stores';

describe('collectSettings', () => {
	beforeEach(() => {
		pointsToWin.set(7);
		gameMasterStreamerName.set('LH_Lucky');
		gamemasterCamLink.set(null);
		memoryAnzCol.set(6);
		memoryAnzRows.set(4);
		memoryAnzRounds.set(3);
		kartenkundePointsToWin.set(2);
		kartenkundeQuestions.set([]);
	});

	it('takes the show settings from the stores', () => {
		const settings = collectSettings();

		expect(settings.version).toBe(SETTINGS_EXPORT_VERSION);
		expect(settings.show).toEqual({
			pointsToWin: 7,
			streamerName: 'LH_Lucky',
			gamemasterCamLink: null
		});
	});

	it('includes every game that exposes settings', () => {
		const settings = collectSettings();

		expect(settings.games.memory).toEqual({ columns: 6, rows: 4, rounds: 3 });
		expect(settings.games.kartenkunde).toEqual({ roundsToWin: 2, questions: [] });
	});

	it('carries the kartenkunde questions with flattened coordinates', () => {
		kartenkundeQuestions.set([
			{ id: 'a', question: 'Wo liegt Bern?', location: { lat: 46.95, lng: 7.44 } }
		]);

		expect(collectSettings().games.kartenkunde).toEqual({
			roundsToWin: 2,
			questions: [{ id: 'a', question: 'Wo liegt Bern?', lat: 46.95, lng: 7.44 }]
		});
	});

	it('reduces a blank cam link to null', () => {
		gamemasterCamLink.set('   ');

		expect(collectSettings().show.gamemasterCamLink).toBeNull();
	});

	it('records when the export was taken', () => {
		const settings = collectSettings(new Date('2026-08-24T18:30:00.000Z'));

		expect(settings.exportedAt).toBe('2026-08-24T18:30:00.000Z');
	});

	it('produces JSON that parses back to the same values', () => {
		const settings = collectSettings();

		expect(JSON.parse(serializeSettings(settings))).toEqual(settings);
	});
});

describe('describeSettings', () => {
	it('summarises the show and each configured game', () => {
		memoryAnzCol.set(6);
		memoryAnzRows.set(4);
		memoryAnzRounds.set(3);
		kartenkundeQuestions.set([
			{ id: 'a', question: 'Wo liegt Bern?', location: { lat: 46.95, lng: 7.44 } }
		]);
		kartenkundePointsToWin.set(2);

		const sections = describeSettings(collectSettings());

		expect(sections.map((section) => section.id)).toEqual(['show', 'memory', 'kartenkunde']);
		expect(sections[1].summary).toBe('6 × 4 Karten (12 Paare), 3 Runden');
		expect(sections[2].summary).toBe('1 Frage, 2 Runden zum Sieg');
	});
});

describe('settingsFileName', () => {
	it('stamps the local date and time into the name', () => {
		const name = settingsFileName(new Date(2026, 7, 24, 20, 43));

		expect(name).toBe('gameshow-einstellungen-2026-08-24-2043.json');
	});
});
