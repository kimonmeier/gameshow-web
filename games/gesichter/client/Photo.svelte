<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import type { Tile } from '../server';

	let { ctx, tiles }: { ctx: ClientContext; tiles: Tile[] } = $props();
	const byPlace = $derived(new Map(tiles.map((tile) => [tile.at, tile.url])));
</script>

<div class="photo">
	{#each { length: 16 } as _, at (at)}
		<div class="tile">
			{#if byPlace.has(at)}
				<img src={ctx.url(byPlace.get(at)!)} alt="" />
			{/if}
		</div>
	{/each}
</div>

<style>
	.photo {
		display: grid;
		grid-template: repeat(4, 1fr) / repeat(4, 1fr);
		aspect-ratio: 1;
		height: 100%;
		max-width: 100%;
		overflow: hidden;
		border-radius: 1.2rem;
	}
	.tile {
		background: linear-gradient(135deg, #3b2a68, #262044);
		box-shadow: inset 0 0 0 1px #6b4fa866;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		animation: in 0.35s ease-out;
	}
	@keyframes in {
		from {
			opacity: 0;
		}
	}
</style>
