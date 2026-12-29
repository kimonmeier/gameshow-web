import { describe, expect, it } from 'vitest';
import { labelOf } from './people';
import { toServerUrl } from './session.svelte';

describe('Serveradresse', () => {
	it.each([
		['show.example.ch', 'https://show.example.ch'],
		['https://show.example.ch/', 'https://show.example.ch'],
		['192.168.1.20:3001', 'http://192.168.1.20:3001'],
		['172.20.0.5:3001', 'http://172.20.0.5:3001'],
		['172.40.0.5', 'https://172.40.0.5'],
		['localhost:3001', 'http://localhost:3001'],
		['wohnzimmer-pc:3001', 'http://wohnzimmer-pc:3001'],
	])('macht aus %s die Adresse %s', (input, expected) => {
		expect(toServerUrl(input)).toBe(expected);
	});
});

describe('Beschriftung einer Seite', () => {
	const view = (name: string, members: string[]) =>
		({
			teams: [{ id: 'violett', name, members }],
			people: members.map((id) => ({ id, name: id.toUpperCase() })),
		}) as any;

	it('nennt bei einer Person ihren Namen, sonst den des Teams', () => {
		expect(labelOf(view('Team Violett', ['anna']), 'violett' as any)).toBe('ANNA');
		expect(labelOf(view('Team Violett', ['anna', 'cem']), 'violett' as any)).toBe('Team Violett');
		expect(labelOf(view('Die Füchse', ['anna']), 'violett' as any)).toBe('ANNA');
		expect(labelOf(view('Team Violett', []), 'violett' as any)).toBe('Violett');
	});
});
