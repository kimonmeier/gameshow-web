<script lang="ts">
	import '@fontsource-variable/inter';
	import '../app.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { setMusic } from '$lib/audio.svelte';
	import { own, startCamera, stopCamera } from '$lib/camera.svelte';
	import { desktop } from '$lib/desktop';
	import { announce, preload } from '$lib/games.svelte';
	import { session } from '$lib/session.svelte';

	import { untrack } from 'svelte';

	let { children } = $props();

	$effect(() => {
		if (session.view) preload(session.view.packages.map(({ hash }) => hash));
	});
	// Nach jeder Neuverbindung weiss der Server nicht mehr, was schon geladen ist.
	$effect(() => {
		if (session.connection !== 'online') return;
		announce();
		session.report({ kind: 'camera', status: untrack(() => own.status) });
	});
	/** Die Übertragung läuft weiter, solange der Platz derselbe ist, auch ohne Verbindung. */
	const stream = $derived.by(() => {
		const { view } = session;
		if (!view || view.role === 'stage') return '';
		const camera =
			view.role === 'gamemaster'
				? view.gamemaster.camera
				: view.people.find((person) => person.id === view.me)?.camera;
		return camera ? `${camera.id}/${camera.password}` : '';
	});
	$effect(() => {
		if (!stream) return;
		const [id, password] = stream.split('/');
		untrack(() => startCamera({ id, password }));
		return stopCamera;
	});
	$effect(() => setMusic(session.view?.music ?? false));
	$effect(() => desktop?.setLive(session.view?.started ?? false));
	// Ohne Verbindung geht es zurück auf die Startseite, dort steht auch warum.
	$effect(() => {
		if (session.connection === 'off' && page.url.pathname !== '/') void goto('/');
	});
</script>

{@render children()}
