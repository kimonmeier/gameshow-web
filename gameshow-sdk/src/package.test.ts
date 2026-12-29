import { generateKeyPairSync } from 'node:crypto';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { GameInfo } from './index';
import { createPackage, isServerOnly, openPackage } from './package';
import { fillText, rulesText } from './rules';
import { readSettings, type Field } from './settings';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const info: GameInfo = {
	id: 'test',
	name: 'Test',
	version: '1.0.0',
	description: '',
	apiVersion: 1,
};
const files = {
	'server.js': strToU8('server'),
	'client.js': strToU8('client'),
	'regeln.md': strToU8('regeln'),
	'secret/loesung.txt': strToU8('42'),
};
const bytes = createPackage(info, files, privateKey);
const change = (edit: (content: Record<string, Uint8Array>) => void) => {
	const content = unzipSync(bytes);
	edit(content);
	return zipSync(content);
};

describe('Spielpaket', () => {
	it('lässt sich mit dem richtigen Schlüssel öffnen', () => {
		expect(openPackage(bytes, [publicKey]).manifest.name).toBe('Test');
	});

	it('wird nach jeder Veränderung abgelehnt', () => {
		const other = generateKeyPairSync('ed25519').publicKey;
		expect(() => openPackage(bytes, [other])).toThrow(/Signatur/);
		expect(() => openPackage(bytes, [])).toThrow(/Signatur/);
		const broken = [
			change((c) => (c['server.js'] = strToU8('böse'))),
			change((c) => delete c['client.js']),
			change((c) => (c['assets/neu.js'] = strToU8('x'))),
			change((c) => (c['manifest.json'] = strToU8('{}'))),
			change((c) => delete c['manifest.sig']),
		];
		for (const candidate of broken) expect(() => openPackage(candidate, [publicKey])).toThrow();
	});

	it('nimmt keine Namen, die aus dem Ordner ausbrechen', () => {
		for (const name of ['../x', 'assets/../../x', '/etc/x', 'assets\\x', 'irgendwas.js']) {
			const candidate = createPackage(info, { ...files, [name]: strToU8('x') }, privateKey);
			expect(() => openPackage(candidate, [publicKey])).toThrow(/Dateiname/);
		}
	});

	it('lehnt eine andere Version des Vertrags ab', () => {
		const candidate = createPackage({ ...info, apiVersion: 2 }, files, privateKey);
		expect(() => openPackage(candidate, [publicKey])).toThrow(/App-Version/);
	});

	it('hält Serverteil und Lösungen vom Verteilen fern', () => {
		expect(Object.keys(files).filter((name) => !isServerOnly(name))).toEqual([
			'client.js',
			'regeln.md',
		]);
	});
});

describe('Einstellungen', () => {
	const fields: Field[] = [
		{ key: 'count', label: 'Anzahl', type: 'number', default: 3, min: 1, max: 5 },
		{
			key: 'items',
			label: 'Fragen',
			type: 'list',
			min: 1,
			fields: [
				{ key: 'text', label: 'Text', type: 'text' },
				{ key: 'photo', label: 'Foto', type: 'image' },
			],
		},
	];
	const photo = `upload:${'a'.repeat(32)}`;

	it('ergänzt Standardwerte und wirft Unbekanntes weg', () => {
		const { settings, problems } = readSettings(fields, {
			items: [{ text: 'Wer?', photo, extra: 1 }],
			fremd: true,
		});
		expect(settings).toEqual({ count: 3, items: [{ text: 'Wer?', photo }] });
		expect(problems).toEqual([]);
	});

	it('nennt verständlich, was fehlt', () => {
		const { problems } = readSettings(fields, {
			count: 9,
			items: [{ text: ' ', photo: '../../show.json' }],
		});
		expect(problems).toEqual([
			'Anzahl: höchstens 5',
			'Fragen 1, Text: fehlt',
			'Fragen 1, Foto: kein Bild gewählt',
		]);
		expect(readSettings(fields, null).problems).toEqual(['Fragen: mindestens 1 Einträge']);
	});
});

it('lässt Sätze fürs Team bei 1 gegen 1 weg', () => {
	const text = 'Eins. {Zwei.} Drei.\n';
	expect(rulesText(text, false)).toBe('Eins. Drei.');
	expect(rulesText(text, true)).toBe('Eins. Zwei. Drei.');

	const both = 'Der Punkt geht an {das andere Team // die andere Person}. {Im Team. // Allein.}';
	expect(rulesText(both, true)).toBe('Der Punkt geht an das andere Team. Im Team.');
	expect(rulesText(both, false)).toBe('Der Punkt geht an die andere Person. Allein.');
});

it('setzt Einstellungen in den Regeltext ein', () => {
	const rules =
		'Wer zuerst [toWin|Punkt|Punkte] hat.[mode=a: Nur A.][mode=b: Nur B.] {Im Team [toWin].}';
	expect(rulesText(rules, false, { toWin: 5, mode: 'b' })).toBe(
		'Wer zuerst fünf Punkte hat. Nur B.',
	);
	expect(rulesText(rules, true, { toWin: 20, mode: 'a' })).toBe(
		'Wer zuerst 20 Punkte hat. Nur A. Im Team 20.',
	);
	expect(fillText('[toWin|Punkt gewinnt|Punkte gewinnen]', { toWin: 1 })).toBe('1 Punkt gewinnt');
	expect(fillText('Alle [step|Sekunde|Sekunden]', { step: 2.5 })).toBe('Alle 2,5 Sekunden');
});
