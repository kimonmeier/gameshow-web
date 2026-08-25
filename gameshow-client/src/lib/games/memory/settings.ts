import { get } from 'svelte/store';
import type { GameSettingsSource } from '../types';
import { readCount } from '$services/settings/values';
import { memoryAnzCol, memoryAnzRounds, memoryAnzRows } from './stores';

export const memorySettings: GameSettingsSource = {
	export: () => ({
		columns: get(memoryAnzCol),
		rows: get(memoryAnzRows),
		rounds: get(memoryAnzRounds)
	}),

	summary: () => {
		const columns = get(memoryAnzCol);
		const rows = get(memoryAnzRows);
		const pairs = Math.floor((columns * rows) / 2);

		return `${columns} × ${rows} Karten (${pairs} Paare), ${get(memoryAnzRounds)} Runden`;
	},

	import: (data) => {
		const warnings: string[] = [];

		const fields = [
			{ key: 'columns', label: 'Spalten', store: memoryAnzCol },
			{ key: 'rows', label: 'Reihen', store: memoryAnzRows },
			{ key: 'rounds', label: 'Runden', store: memoryAnzRounds }
		];

		for (const field of fields) {
			const value = readCount(data, field.key);

			if (value === undefined) {
				warnings.push(`Memory: „${field.label}“ fehlt oder ist keine Zahl ab 1 - unverändert.`);
				continue;
			}

			field.store.set(value);
		}

		return warnings;
	}
};
