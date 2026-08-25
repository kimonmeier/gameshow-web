import { get } from 'svelte/store';
import { gameMasterStreamerName, gamemasterCamLink } from '$stores/GameStore';
import { pointsToWin } from '$stores/gamemaster/ShowSettingsStore';
import { gameModules } from '$games/registry';

/**
 * Bumped whenever the shape below changes incompatibly, so a file from an
 * older show is recognisable rather than half-readable.
 */
export const SETTINGS_EXPORT_VERSION = 1;

export interface ShowSettingsExport {
	/** Show points a player needs to win the whole gameshow. */
	pointsToWin: number;
	streamerName: string;
	gamemasterCamLink: string | null;
}

export interface SettingsExport {
	version: number;
	/** ISO timestamp, so two files from the same evening stay distinguishable. */
	exportedAt: string;
	show: ShowSettingsExport;
	/** Keyed by game id; only games that expose settings appear. */
	games: Record<string, Record<string, unknown>>;
}

/** One line per section for the overview shown next to the download button. */
export interface SettingsSection {
	id: string;
	label: string;
	summary: string;
}

function trimmedOrNull(value: string | null | undefined): string | null {
	const trimmed = value?.trim();
	return trimmed ? trimmed : null;
}

/** Reads every configured value straight out of the stores. */
export function collectSettings(now: Date = new Date()): SettingsExport {
	const games: Record<string, Record<string, unknown>> = {};

	for (const module of gameModules) {
		if (module.settings) {
			games[module.id] = module.settings.export();
		}
	}

	return {
		version: SETTINGS_EXPORT_VERSION,
		exportedAt: now.toISOString(),
		show: {
			pointsToWin: get(pointsToWin),
			streamerName: get(gameMasterStreamerName) ?? '',
			gamemasterCamLink: trimmedOrNull(get(gamemasterCamLink))
		},
		games
	};
}

/** The same content as `collectSettings`, described for a human. */
export function describeSettings(settings: SettingsExport): SettingsSection[] {
	const camLink = settings.show.gamemasterCamLink;

	const sections: SettingsSection[] = [
		{
			id: 'show',
			label: 'Show',
			summary: [
				`${settings.show.pointsToWin} Punkte zum Sieg`,
				`Twitch: ${settings.show.streamerName || '—'}`,
				`Moderator-Cam: ${camLink ? 'gesetzt' : '—'}`
			].join(' · ')
		}
	];

	for (const module of gameModules) {
		if (module.settings) {
			sections.push({
				id: module.id,
				label: module.displayName,
				summary: module.settings.summary()
			});
		}
	}

	return sections;
}

export function serializeSettings(settings: SettingsExport): string {
	return JSON.stringify(settings, null, '\t');
}

/** `gameshow-einstellungen-2026-08-24-2043.json` - sorts chronologically. */
export function settingsFileName(now: Date = new Date()): string {
	const pad = (value: number) => String(value).padStart(2, '0');

	const stamp = [
		now.getFullYear(),
		pad(now.getMonth() + 1),
		pad(now.getDate()),
		`${pad(now.getHours())}${pad(now.getMinutes())}`
	].join('-');

	return `gameshow-einstellungen-${stamp}.json`;
}

/**
 * Hands the JSON to the browser as a download.
 *
 * The object URL is revoked on the next tick rather than immediately: Firefox
 * cancels an in-flight download when the URL dies too early.
 */
export function downloadSettings(contents: string, fileName: string): void {
	const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
	const link = document.createElement('a');

	link.href = url;
	link.download = fileName;
	document.body.appendChild(link);
	link.click();
	link.remove();

	setTimeout(() => URL.revokeObjectURL(url), 0);
}
