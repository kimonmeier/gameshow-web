import { spawn } from 'node:child_process';
import { build, context } from 'esbuild';
import { trustedKeys } from '../gameshow-sdk/trusted-keys.mjs';

const watch = process.argv.includes('--watch');
let child;

const options = {
	entryPoints: ['src/index.ts'],
	bundle: true,
	platform: 'node',
	target: 'node22',
	format: 'esm',
	outfile: 'dist/index.mjs',
	banner: {
		js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
	},
	define: { __TRUSTED_KEYS__: JSON.stringify(trustedKeys()) },
	logLevel: 'info',
	plugins: watch
		? [
				{
					name: 'neustart',
					setup: (b) =>
						b.onEnd(({ errors }) => {
							if (errors.length) return;
							const start = () => {
								child = spawn(process.execPath, ['dist/index.mjs'], {
									stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
									env: { ...process.env, WATCH_GAMES: '1' },
								});
							};
							if (!child || child.exitCode !== null) return start();
							child.once('exit', start);
							child.send('stop');
						}),
				},
			]
		: [],
};

if (watch) await (await context(options)).watch();
else await build(options);
