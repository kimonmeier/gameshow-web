import { get } from 'svelte/store';
import type { KartenkundeQuestion } from 'gameshow-lib/games/kartenkunde/KartenkundeQuestion';
import type { GameSettingsSource } from '../types';
import { asRecord, readArray, readCount, readNumber, readString } from '$services/settings/values';
import { kartenkundePointsToWin, kartenkundeQuestions } from './stores';

/** Turns one entry of the file's `questions` array into a question, or null. */
function parseQuestion(entry: unknown, index: number, warnings: string[]): KartenkundeQuestion | null {
	const record = asRecord(entry);
	const position = `Frage ${index + 1}`;

	if (!record) {
		warnings.push(`Kartenkunde: ${position} ist kein Objekt - übersprungen.`);
		return null;
	}

	const question = readString(record, 'question');
	const lat = readNumber(record, 'lat');
	const lng = readNumber(record, 'lng');

	if (question === undefined || lat === undefined || lng === undefined) {
		warnings.push(`Kartenkunde: ${position} braucht question, lat und lng - übersprungen.`);
		return null;
	}

	if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
		warnings.push(`Kartenkunde: ${position} liegt nicht auf der Karte - übersprungen.`);
		return null;
	}

	return {
		// A missing or duplicated id would break the table's row keys, so the
		// file's id is only trusted as far as being a non-empty string.
		id: readString(record, 'id') || crypto.randomUUID(),
		question,
		location: { lat, lng }
	};
}

export const kartenkundeSettings: GameSettingsSource = {
	export: () => ({
		roundsToWin: get(kartenkundePointsToWin),
		// Copied field by field so a later store change cannot silently widen
		// the export, and so the result is plain JSON-safe data.
		questions: get(kartenkundeQuestions).map((question) => ({
			id: question.id,
			question: question.question,
			lat: question.location.lat,
			lng: question.location.lng
		}))
	}),

	summary: () => {
		const count = get(kartenkundeQuestions).length;
		const questions = count === 1 ? '1 Frage' : `${count} Fragen`;

		return `${questions}, ${get(kartenkundePointsToWin)} Runden zum Sieg`;
	},

	import: (data) => {
		const warnings: string[] = [];

		const roundsToWin = readCount(data, 'roundsToWin');

		if (roundsToWin === undefined) {
			warnings.push('Kartenkunde: „Runden zum Sieg“ fehlt oder ist keine Zahl ab 1 - unverändert.');
		} else {
			kartenkundePointsToWin.set(roundsToWin);
		}

		const entries = readArray(data, 'questions');

		if (!entries) {
			warnings.push('Kartenkunde: keine Fragenliste in der Datei - Fragen unverändert.');
			return warnings;
		}

		const seenIds = new Set<string>();
		const questions: KartenkundeQuestion[] = [];

		for (const [index, entry] of entries.entries()) {
			const question = parseQuestion(entry, index, warnings);

			if (!question) {
				continue;
			}

			if (seenIds.has(question.id)) {
				question.id = crypto.randomUUID();
			}

			seenIds.add(question.id);
			questions.push(question);
		}

		kartenkundeQuestions.set(questions);

		return warnings;
	}
};
