import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';

const path = () => join(app.getPath('userData'), 'einstellungen.json');

export function readSettings(): { beta?: boolean } {
	try {
		return JSON.parse(readFileSync(path(), 'utf8'));
	} catch {
		return {};
	}
}

export const writeSettings = (settings: { beta?: boolean }) =>
	writeFileSync(path(), JSON.stringify({ ...readSettings(), ...settings }));
