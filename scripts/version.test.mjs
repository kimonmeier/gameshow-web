import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	addSection,
	findSection,
	latestStable,
	nextVersion,
	parseCommit,
	renderSection,
} from './version.mjs';

const commit = (subject, body) => parseCommit({ hash: 'abcdef1234', subject, body });

test('liest Typ, Bereich und Bruch', () => {
	assert.equal(commit('Added Release Key'), null);
	assert.equal(commit('feat(server): neu').scope, 'server');
	assert.equal(commit('feat!: anders').breaking, true);
	const footer = commit('fix: x', 'Text\n\nBREAKING CHANGE: alte Apps gehen nicht mehr');
	assert.equal(footer.breaking, true);
	assert.equal(footer.note, 'alte Apps gehen nicht mehr');
});

test('der stärkste Commit bestimmt die Version', () => {
	const next = (...subjects) =>
		nextVersion(
			'1.4.2',
			subjects.map((s) => commit(s)),
		);
	assert.equal(next('fix: a'), '1.4.3');
	assert.equal(next('fix: a', 'feat: b'), '1.5.0');
	assert.equal(next('feat: b', 'refactor!: c'), '2.0.0');
	assert.equal(next('chore: a', 'docs: b', 'ci: c'), null);
	assert.equal(next(), null);
});

test('zählt Betas weiter', () => {
	const beta = (tags) => nextVersion('1.0.2', [commit('feat: a')], { beta: true, tags });
	assert.equal(beta([]), '1.1.0-beta.1');
	assert.equal(beta(['v1.1.0-beta.9', 'v1.1.0-beta.10', 'v1.2.0-beta.20']), '1.1.0-beta.11');
});

test('findet die letzte fertige Version', () => {
	assert.equal(latestStable(['v1.9.0', 'v1.10.0', 'v1.11.0-beta.1', 'alt']), '1.10.0');
	assert.equal(latestStable([]), undefined);
});

test('schreibt den Changelog, die fertige Version ersetzt ihre Betas', () => {
	const section = (version) =>
		renderSection(version, '2027-01-01', [
			commit('feat(app): a'),
			commit('fix: b'),
			commit('ci: c'),
		]);
	let text = addSection('', section('1.0.0'));
	text = addSection(text, section('1.1.0-beta.1'));
	assert.match(text, /## 1\.1\.0-beta\.1 /);
	text = addSection(text, section('1.1.0'));
	assert.deepEqual(text.match(/^## \S+/gm), ['## 1.1.0', '## 1.0.0']);
	assert.equal(
		findSection(text, '1.1.0'),
		'### Neu\n\n- **app:** a (abcdef1)\n\n### Behoben\n\n- b (abcdef1)\n',
	);
	assert.equal(findSection(text, '1.1'), null);
});
