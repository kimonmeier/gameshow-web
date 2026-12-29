// Bestimmt aus den Conventional Commits die nächste Version und schreibt CHANGELOG.md.
//   node scripts/version.mjs [--beta] [--dry-run]   Version setzen, bzw. nur zeigen
//   node scripts/version.mjs --notes 1.2.3          Abschnitt einer Version ausgeben
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HEAD =
	'# Changelog\n\nEntsteht beim Release von selbst aus den Commits. Nicht von Hand ändern.\n';
const SECTIONS = [
	['Bricht mit Früherem', (c) => c.breaking],
	['Neu', (c) => !c.breaking && c.type === 'feat'],
	['Behoben', (c) => !c.breaking && c.type === 'fix'],
	['Schneller', (c) => !c.breaking && c.type === 'perf'],
	['Zurückgenommen', (c) => !c.breaking && c.type === 'revert'],
];

/** `null`, wenn der Commit nicht nach Conventional Commits geschrieben ist. */
export function parseCommit({ hash, subject, body = '' }) {
	const match = /^([a-z]+)(?:\(([^)]+)\))?(!)?: +(.+)$/i.exec(subject);
	if (!match) return null;
	const note = /^BREAKING[ -]CHANGE: +(.+)$/m.exec(body)?.[1];
	return {
		hash,
		type: match[1].toLowerCase(),
		scope: match[2],
		breaking: !!match[3] || !!note,
		text: match[4],
		note,
	};
}

/** Nächste Version ab der letzten fertigen. `null`: Kein Commit ändert etwas für die Benutzer. */
export function nextVersion(last, commits, { beta = false, tags = [] } = {}) {
	const [major, minor, patch] = last.split('.').map(Number);
	const has = (...types) => commits.some((c) => types.includes(c.type));
	let next;
	if (commits.some((c) => c.breaking)) next = `${major + 1}.0.0`;
	else if (has('feat')) next = `${major}.${minor + 1}.0`;
	else if (has('fix', 'perf', 'revert')) next = `${major}.${minor}.${patch + 1}`;
	else return null;
	if (!beta) return next;
	const prefix = `v${next}-beta.`;
	const used = tags.filter((t) => t.startsWith(prefix)).map((t) => Number(t.slice(prefix.length)));
	return `${next}-beta.${Math.max(0, ...used) + 1}`;
}

export function renderSection(version, date, commits) {
	const parts = [`## ${version} (${date})`];
	for (const [title, belongs] of SECTIONS) {
		const lines = commits
			.filter(belongs)
			.map(
				(c) =>
					`- ${c.scope ? `**${c.scope}:** ` : ''}${c.text} (${c.hash.slice(0, 7)})` +
					(c.note ? `\n  ${c.note}` : ''),
			);
		if (lines.length) parts.push(`### ${title}`, lines.join('\n'));
	}
	return parts.join('\n\n') + '\n';
}

const sections = (changelog) => changelog.split(/^(?=## )/m).slice(1);

/** Neuster Abschnitt zuoberst. Betas fallen weg, denn der neue enthält alles seit der letzten fertigen Version. */
export function addSection(changelog, section) {
	const old = sections(changelog).filter((s) => !/^## \S+-beta\./.test(s));
	return [HEAD, section, ...old].map((s) => s.trimEnd()).join('\n\n') + '\n';
}

export function findSection(changelog, version) {
	const found = sections(changelog).find((s) => s.startsWith(`## ${version} `));
	return found ? found.slice(found.indexOf('\n')).trim() + '\n' : null;
}

export function latestStable(tags) {
	return tags
		.map((t) => /^v(\d+\.\d+\.\d+)$/.exec(t)?.[1])
		.filter(Boolean)
		.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
		.at(-1);
}

function main(args) {
	const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
	const git = (...params) => execFileSync('git', params, { encoding: 'utf8', cwd: file('.') });
	const lines = (text) => text.split('\n').filter(Boolean);
	const path = file('CHANGELOG.md');
	const changelog = existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : '';

	if (args[0] === '--notes') {
		const notes = findSection(changelog, args[1]);
		if (!notes) throw new Error(`Im Changelog fehlt ${args[1]}.`);
		process.stdout.write(notes);
		return;
	}
	const unknown = args.find((a) => !['--beta', '--dry-run'].includes(a));
	if (unknown) throw new Error(`Unbekannt: ${unknown}`);

	const last = latestStable(lines(git('tag', '--merged', 'HEAD')));
	if (!last) throw new Error('Kein Tag wie v1.0.0 gefunden. Ist die ganze Geschichte geladen?');
	const raw = git('log', '--no-merges', '--format=%H%x1f%s%x1f%b%x1e', `v${last}..HEAD`)
		.split('\x1e')
		.map((entry) => entry.trim())
		.filter(Boolean)
		.map((entry) => {
			const [hash, subject, body] = entry.split('\x1f');
			return { hash, subject, body };
		});
	const commits = raw.map(parseCommit).filter(Boolean);
	for (const c of raw.filter((c) => !parseCommit(c)))
		console.warn(
			`Nicht im Changelog, kein Conventional Commit: ${c.hash.slice(0, 7)} ${c.subject}`,
		);

	const version = nextVersion(last, commits, {
		beta: args.includes('--beta'),
		tags: lines(git('tag')),
	});
	if (!version)
		throw new Error(
			`Seit v${last} gibt es kein feat, fix, perf oder revert. Nichts zu veröffentlichen.`,
		);

	const section = renderSection(version, new Date().toISOString().slice(0, 10), commits);
	console.log(`v${last} -> v${version}\n\n${section}`);
	if (args.includes('--dry-run')) return;

	const manifest = file('gameshow-desktop/package.json');
	const text = readFileSync(manifest, 'utf8');
	writeFileSync(manifest, text.replace(/("version": ")[^"]+/, `$1${version}`));
	writeFileSync(path, addSection(changelog, section));
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	try {
		main(process.argv.slice(2));
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}
