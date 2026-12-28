import { readable } from 'svelte/store';

/** Test stub for SvelteKit's $app/stores. */
export const page = readable({ url: new URL('http://localhost/'), params: {} });
export const navigating = readable(null);
export const updated = readable(false);
