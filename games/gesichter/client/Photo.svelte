<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import type { Tile } from '../server';
	import Field from './Field.svelte';

	/** `whole`: Aufgelöst, die Fugen schliessen sich zu einem Bild. */
	let {
		ctx,
		tiles,
		whole = false,
	}: { ctx: ClientContext; tiles: Tile[]; whole?: boolean } = $props();
	const byPlace = $derived(new Map(tiles.map((tile) => [tile.at, ctx.url(tile.url)])));

	/** Setzt die Teile zu einem Bild zusammen. Einzeln blieben beim Runden Fugen sichtbar. */
	function join(canvas: HTMLCanvasElement) {
		const parts = [...byPlace].map(async ([at, src]) => {
			const image = new Image();
			image.src = src;
			await image.decode();
			return { at, image };
		});
		Promise.all(parts).then(
			(loaded) => {
				const size = loaded[0]?.image.naturalWidth ?? 0;
				canvas.width = canvas.height = size * 4;
				const pen = canvas.getContext('2d')!;
				for (const { at, image } of loaded)
					pen.drawImage(image, (at % 4) * size, Math.floor(at / 4) * size, size, size);
			},
			// Lädt ein Teil nicht, bleiben die einzelnen Felder stehen.
			() => {},
		);
	}
</script>

<div class={['photo', whole && 'whole']}>
	{#each { length: 16 } as _, at (at)}<Field src={byPlace.get(at) ?? null} {at} />{/each}
	{#if whole}<canvas {@attach join}></canvas>{/if}
</div>

<style>
	.photo {
		--round: 0.5rem;
		position: relative;
		display: grid;
		grid-template: repeat(4, 1fr) / repeat(4, 1fr);
		gap: 0.3rem;
		aspect-ratio: 1;
		height: 100%;
		max-width: 100%;
		perspective: 60rem;
		transition: gap 0.5s cubic-bezier(0.3, 1.2, 0.5, 1);
	}
	.whole {
		--round: 0;
		gap: 0;
		animation: land 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		animation: join 0.3s 0.4s backwards;
	}
	@keyframes join {
		from {
			opacity: 0;
		}
	}
	.whole::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(110deg, transparent 40%, #ffffff66 50%, transparent 60%);
		background-size: 300% 100%;
		background-position: -150% 0;
		animation: sweep 0.9s ease-out;
	}
	@keyframes land {
		40% {
			transform: scale(1.05);
		}
	}
	@keyframes sweep {
		from {
			background-position: 150% 0;
		}
	}
</style>
