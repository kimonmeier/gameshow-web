import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
export default {
	preprocess: vitePreprocess(),
	kit: {
		// Alles läuft in der App selbst, jede Adresse beginnt mit index.html.
		adapter: adapter({ fallback: 'index.html' }),
		// Eine App-Hülle ohne Netz: keine Prüfung auf neue Versionen, keine Aussenadressen.
		csp: {
			mode: 'hash',
			directives: {
				'default-src': ['self'],
				'script-src': ['self'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:', 'http:', 'https:'],
				'media-src': ['self', 'data:', 'blob:', 'http:', 'https:'],
				'connect-src': ['self', 'http:', 'https:', 'ws:', 'wss:'],
				'frame-src': ['self', 'https://vdo.ninja', 'https://*.vdo.ninja', 'https://www.giambaj.it'],
				'object-src': ['none'],
				'base-uri': ['self'],
			},
		},
	},
};
