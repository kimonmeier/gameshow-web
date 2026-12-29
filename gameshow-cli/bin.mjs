#!/usr/bin/env node
// Übersetzt das Werkzeug beim Start selbst, es braucht keinen Bauschritt.
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const outfile = here(`./.cache/gsgame-${process.pid}.mjs`);

await build({
	entryPoints: [here('./src/index.ts')],
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node22',
	external: ['esbuild', 'svelte', 'svelte/*'],
	outfile,
});

const { rmSync } = await import('node:fs');
const { main } = await import(pathToFileURL(outfile).href);
rmSync(outfile);
await main(process.argv.slice(2));
