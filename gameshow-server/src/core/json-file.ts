import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Schreibt erst daneben und benennt dann um. Stirbt der Server mittendrin,
 * bleibt der alte Stand ganz.
 */
export function writeFileSafely(path: string, content: string | Uint8Array): void {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(`${path}.neu`, content);
	renameSync(`${path}.neu`, path);
}

export function readJson(path: string): any {
	let text: string;

	try {
		text = readFileSync(path, 'utf8');
	} catch {
		return undefined;
	}

	try {
		return JSON.parse(text);
	} catch (error) {
		// Aufheben statt überschreiben, vielleicht ist noch etwas zu retten.
		renameSync(path, `${path}.defekt`);
		console.error(`${path} ist unlesbar und liegt jetzt unter ${path}.defekt`, error);
		return undefined;
	}
}
