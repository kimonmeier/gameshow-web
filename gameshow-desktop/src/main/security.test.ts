import { sep } from 'node:path';
import { expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, net: {}, protocol: {} }));
const { insideFolder } = await import('./protocol');
const { redact } = await import('./errors');

it('liefert nur Dateien aus dem Ordner der Oberfläche', () => {
	const folder = `${sep}app${sep}ui`;
	expect(insideFolder(folder, '/fonts/a.ttf')).toBe([folder, 'fonts', 'a.ttf'].join(sep));
	for (const path of ['/../geheim', '/%2e%2e/geheim', '/..%5Cgeheim', '/']) {
		const file = insideFolder(folder, path);
		expect(file === null || file.startsWith(folder + sep)).toBe(true);
	}
	expect(insideFolder(folder, '/..%2Fui-kopie/x')).toBeNull();
});

it('schickt in Fehlerberichten weder Benutzernamen noch Adressen mit', () => {
	expect(redact('C:\\Users\\Anna\\x.js an https://show.example.ch/?buehne=abc')).toBe(
		'C:\\Users\\…\\x.js an https://…',
	);
});
