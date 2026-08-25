import { get } from 'svelte/store';
import { gameMasterStreamerName, gamemasterCamLink } from '$stores/GameStore';
import { pointsToWin } from '$stores/gamemaster/ShowSettingsStore';
import { findGameModule, gameModules } from '$games/registry';
import { asGameId } from 'gameshow-lib/OpaqueTypes';
import App from '$services/GameManager';
import { SETTINGS_EXPORT_VERSION } from './SettingsExport';
import { asRecord, readCount, readString } from './values';

/** What an import actually did, so nothing is applied silently. */
export interface ImportReport {
	applied: string[];
	warnings: string[];
}

export type ParseResult =
	| { ok: true; settings: Record<string, unknown> }
	| { ok: false; error: string };

/**
 * Turns file text into the object `applySettings` expects.
 *
 * Only the envelope is checked here - version and overall shape. Every field
 * inside is validated at the point it is applied, so one bad value costs that
 * value rather than the whole file.
 */
export function parseSettingsFile(text: string): ParseResult {
	if (text.trim().length === 0) {
		return { ok: false, error: 'Keine Daten. Datei wählen oder JSON einfügen.' };
	}

	let parsed: unknown;

	try {
		parsed = JSON.parse(text);
	} catch (error) {
		return { ok: false, error: `Kein gültiges JSON: ${String(error)}` };
	}

	const settings = asRecord(parsed);

	if (!settings) {
		return { ok: false, error: 'Die Datei enthält kein JSON-Objekt.' };
	}

	const version = settings.version;

	if (typeof version !== 'number') {
		return { ok: false, error: 'Keine Versionsangabe - das ist keine Einstellungsdatei.' };
	}

	if (version !== SETTINGS_EXPORT_VERSION) {
		return {
			ok: false,
			error: `Version ${version} wird nicht unterstützt (erwartet: ${SETTINGS_EXPORT_VERSION}).`
		};
	}

	return { ok: true, settings };
}

/** Show-wide values, with the two the server has to hear about right away. */
function applyShowSettings(settings: Record<string, unknown>, report: ImportReport): void {
	const show = asRecord(settings.show);

	if (!show) {
		report.warnings.push('Kein „show“-Abschnitt in der Datei - Show-Einstellungen unverändert.');
		return;
	}

	const target = readCount(show, 'pointsToWin');

	if (target === undefined) {
		report.warnings.push('Show: „Punkte zum Sieg“ fehlt oder ist keine Zahl ab 1 - unverändert.');
	} else {
		pointsToWin.set(target);
		report.applied.push(`Punkte zum Sieg: ${target}`);
	}

	const streamerName = readString(show, 'streamerName');

	if (streamerName === undefined) {
		report.warnings.push('Show: „Twitch Name“ fehlt - unverändert.');
	} else {
		gameMasterStreamerName.set(streamerName);
		report.applied.push(`Twitch Name: ${streamerName || '—'}`);
	}

	// null is a real value here - it means "no cam" - so only a wrong type is
	// a reason to leave the current link alone.
	const camLink = show.gamemasterCamLink;

	if (camLink === null || typeof camLink === 'string') {
		gamemasterCamLink.set(camLink);
		report.applied.push(`Moderator-Cam: ${camLink ? camLink : '—'}`);
	} else {
		report.warnings.push('Show: „Moderator Cam“ fehlt oder ist kein Text - unverändert.');
	}

	// These two drive the pause screen live, so they only take effect once the
	// server has them. The rest is read from the stores when a game starts.
	const socket = App.getInstance().Socket;

	if (socket) {
		socket.emit('SET_STREAMER_NAME', get(gameMasterStreamerName));
		socket.emit('SET_STREAMER_CAM_LINK', get(gamemasterCamLink) ?? '');
	} else {
		report.warnings.push('Nicht verbunden - Twitch Name und Cam wurden nicht an den Server geschickt.');
	}
}

function applyGameSettings(settings: Record<string, unknown>, report: ImportReport): void {
	const games = asRecord(settings.games) ?? {};

	for (const [id, value] of Object.entries(games)) {
		const module = findGameModule(asGameId(id));

		if (!module?.settings) {
			report.warnings.push(`Unbekanntes Spiel „${id}“ in der Datei - übersprungen.`);
			continue;
		}

		const data = asRecord(value);

		if (!data) {
			report.warnings.push(`${module.displayName}: Abschnitt ist kein Objekt - übersprungen.`);
			continue;
		}

		report.warnings.push(...module.settings.import(data));
		report.applied.push(`${module.displayName}: ${module.settings.summary()}`);
	}

	for (const module of gameModules) {
		if (module.settings && !(module.id in games)) {
			report.warnings.push(`${module.displayName} fehlt in der Datei - Einstellungen unverändert.`);
		}
	}
}

/**
 * Writes a parsed file into the stores the gamemaster tabs read.
 *
 * Best effort by design: every section is applied independently so a file with
 * one broken game still restores everything else.
 */
export function applySettings(settings: Record<string, unknown>): ImportReport {
	const report: ImportReport = { applied: [], warnings: [] };

	applyShowSettings(settings, report);
	applyGameSettings(settings, report);

	return report;
}
