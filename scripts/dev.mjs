// Alles zum Entwickeln: Spiele bauen, Server und Oberfläche, je mit Neuladen.
import { spawn } from 'node:child_process';

process.env.GAMEMASTER_SECRET ??= 'entwicklung';
const parts = [
	['Spiele', 'gameshow-games', 'dev'],
	['Server', 'gameshow-server', 'dev'],
	['Oberfläche', 'gameshow-client', 'dev'],
];
const children = parts.map(([name, workspace, script]) => {
	const child = spawn(`yarn --silent workspace ${workspace} run ${script}`, {
		shell: true,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	for (const stream of [child.stdout, child.stderr]) {
		stream.on('data', (chunk) => process.stdout.write(`[${name}] ${chunk}`));
	}
	return child;
});

console.log(
	'Gamemaster: http://localhost:5173, Passwort siehe GAMEMASTER_SECRET oder «entwicklung»',
);
const stop = () => {
	children.forEach((child) => child.kill());
	process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
