<script lang="ts">
	import { isCameraHost, toCamEmbedUrl, viewUrl, type CameraStream } from 'gameshow-lib/camera';
	import type { CameraStatus } from 'gameshow-lib/protocol';
	import { volume } from '../audio.svelte';
	import { session } from '../session.svelte';

	/** Bild einer Person. Ohne Kamera bleibt der Platz mit ihrem Namen stehen. */
	let {
		name,
		stream,
		status,
		link = null,
		silent = false,
		muted = false,
		connected = true,
		covered = false,
	}: {
		name: string;
		stream: CameraStream;
		status: CameraStatus;
		link?: string | null;
		/** Ton gar nicht erst laden: eigenes Bild, oder ihr redet über Discord. */
		silent?: boolean;
		/** Vorübergehend stumm, in verdeckten Runden. */
		muted?: boolean;
		connected?: boolean;
		/** Noch nicht eingeblendet. Lädt trotzdem schon, damit das Bild dann sofort da ist. */
		covered?: boolean;
	} = $props();

	const sharp = $derived(session.view?.role === 'stage');
	/** Das Publikum hört niemanden, den es noch nicht sieht. Untereinander hört ihr euch immer. */
	const quiet = $derived(silent || muted || (covered && sharp));
	const PATIENCE_MS = 15_000;
	let frame = $state<HTMLIFrameElement>();
	/** Erst wenn sich vdo.ninja meldet, ist es wirklich geladen und nicht eine Fehlerseite. */
	let heard = $state(false);
	let attempt = $state(0);
	const src = $derived(
		link ? toCamEmbedUrl(link) : status === 'live' ? viewUrl(stream, silent, sharp) : null,
	);

	function applySound() {
		frame?.contentWindow?.postMessage(
			{ mute: quiet, volume: quiet ? 0 : volume.voices },
			'*',
		);
	}
	$effect(() => {
		void [quiet, volume.voices];
		applySound();
	});
	/** Der Ton hängt erst, wenn das Bild da ist. */
	function onmessage(event: MessageEvent) {
		if (event.source !== frame?.contentWindow || !isCameraHost(event.origin)) return;
		heard = true;
		if (event.data?.action) applySound();
	}
	function onload() {
		applySound();
		// Fragt nach, damit auch eine stille Seite antwortet.
		frame?.contentWindow?.postMessage({ getStreamIDs: true, cib: 'da' }, '*');
	}
	// Nicht geladen, etwa weil vdo.ninja gerade bremst: mit wachsendem Abstand neu versuchen.
	$effect(() => {
		void src;
		attempt = 0;
	});
	$effect(() => {
		void [src, attempt];
		heard = false;
		const timer = setTimeout(
			() => {
				if (!heard) attempt += 1;
			},
			Math.min(PATIENCE_MS * 2 ** attempt, 120_000),
		);
		return () => clearTimeout(timer);
	});
</script>

<svelte:window {onmessage} />

<div class="camera">
	<span class="initial" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
	{#if src}
		{#key attempt}
			<iframe
				bind:this={frame}
				{src}
				class={[(!heard || covered) && 'hidden']}
				title="Kamera von {name}"
				allow="autoplay"
				{onload}
			></iframe>
		{/key}
	{/if}
	<span class="name">
		{name}{#if muted && !silent}<i title="In dieser Runde stumm"> · stumm</i>{/if}
	</span>
	{#if !connected}<span class="off">Verbindung weg</span>{/if}
</div>

<style>
	.camera {
		position: relative;
		overflow: hidden;
		width: 100%;
		height: 100%;
		background: radial-gradient(circle at 50% 30%, #3b2f63, #1c1732);
		container-type: size;
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		/* Sonst malt der Browser hinter das durchsichtige Bild eine weisse Fläche. */
		color-scheme: normal;
		pointer-events: none;
		transition:
			opacity 0.7s,
			scale 0.7s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.hidden {
		opacity: 0;
		scale: 1.25;
	}
	.initial {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: #6f61a3;
		font: 400 55cqmin var(--font-show);
	}
	.name,
	.off {
		position: absolute;
		left: 0.4rem;
		max-width: calc(100% - 0.8rem);
		padding: 0.05rem 0.55rem;
		overflow: hidden;
		border-radius: 0.4rem;
		background: #0f0d17d9;
		font-size: clamp(0.75rem, 11cqh, 1.05rem);
		font-weight: 650;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		top: 0.4rem;
	}
	.off {
		bottom: 0.4rem;
		background: var(--bad);
		color: #3f0713;
	}
	i {
		color: var(--gold);
		font-style: normal;
	}
</style>
