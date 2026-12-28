import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-auto only supports some environments, see https://kit.svelte.dev/docs/adapter-auto for a list.
		// If your environment is not supported or you settled on a specific environment, switch out the adapter.
		// See https://kit.svelte.dev/docs/adapters for more information about adapters.
		// The app is a SPA (ssr = false in +layout.ts): every route is served by
		// index.html and routed client-side, so adapter-static needs a fallback
		// rather than a prerendered page per route.
		adapter: adapter({ fallback: 'index.html' }),
		alias: {
			'gameshow-lib': '../gameshow-lib/src',
			'gameshow-lib/*': '../gameshow-lib/src/*',
			$components: 'src/lib/components',
			'$components/*': 'src/lib/components/*',
			$models: 'src/lib/models',
			'$models/*': 'src/lib/models/*',
			$stores: 'src/lib/stores',
			'$stores/*': 'src/lib/stores/*',
			$services: 'src/lib/services',
			'$services/*': 'src/lib/services/*',
			$games: 'src/lib/games',
			'$games/*': 'src/lib/games/*'
		}
	}
};

export default config;
