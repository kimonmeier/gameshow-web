import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
	plugins: [svelte({ hot: false })],
	resolve: {
		alias: {
			'gameshow-lib': path.resolve('../gameshow-lib/src'),
			$lib: path.resolve('./src/lib'),
			$services: path.resolve('./src/lib/services'),
			$components: path.resolve('./src/lib/components'),
			$stores: path.resolve('./src/lib/stores'),
			$models: path.resolve('./src/lib/models'),
			$games: path.resolve('./src/lib/games'),
			// SvelteKit's $app modules only exist inside the SvelteKit runtime.
			'$app/navigation': path.resolve('./src/lib/testing/stubs/app-navigation.ts'),
			'$app/environment': path.resolve('./src/lib/testing/stubs/app-environment.ts'),
			'$app/stores': path.resolve('./src/lib/testing/stubs/app-stores.ts'),
		},
		// Vitest must use the browser build of Svelte so stores behave as they do
		// in the app rather than in SSR mode.
		conditions: ['browser'],
	},
	test: {
		environment: 'jsdom',
		server: {
			deps: {
				// Let Vite resolve this with the browser condition rather than
				// letting Node pick the build that pulls in `ws`.
				inline: [/socket.io-client/, /engine.io-client/],
			},
		},
		include: ['src/**/*.test.ts'],
		globals: false,
	},
});
