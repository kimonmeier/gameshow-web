import { build } from 'esbuild';
import { trustedKeys } from '../gameshow-sdk/trusted-keys.mjs';

const shared = {
	bundle: true,
	platform: 'node',
	target: 'node24',
	external: ['electron'],
	logLevel: 'info',
};

await build({
	...shared,
	entryPoints: ['src/main/main.ts'],
	format: 'esm',
	outfile: 'dist/main.mjs',
	banner: {
		js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
	},
	define: {
		__TRUSTED_KEYS__: JSON.stringify(trustedKeys()),
		__SENTRY_DSN__: JSON.stringify(process.env.SENTRY_DSN ?? ''),
	},
});
// Die Brücken laufen in der Sandbox, dort geht nur eine einzelne CommonJS-Datei.
await build({
	...shared,
	entryPoints: ['src/preload/app.ts', 'src/preload/camera.ts'],
	format: 'cjs',
	outdir: 'dist',
	outExtension: { '.js': '.cjs' },
});
