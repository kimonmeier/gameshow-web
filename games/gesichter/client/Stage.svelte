<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Photo from './Photo.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<div class="wrap">
	<h1 style="color: {view.solved ? (game.team(view.winner)?.color ?? 'inherit') : 'inherit'}">
		{view.solved ? view.name : 'Wer steckt dahinter?'}
	</h1>
	<div class="picture"><Photo {ctx} tiles={view.tiles} /></div>
	<div class="info">
		{#if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else if view.solved}
			{view.winner ? `Punkt für ${game.label(view.winner)}` : 'Kein Punkt'}
		{:else if view.running}
			<span class="muted">{view.tiles.length} von 16 Feldern offen</span>
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) 4rem;
		gap: 0.6rem;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.5rem, 6cqh, 3.4rem) / 1.15 var(--font-show);
	}
	.picture {
		display: grid;
		place-items: center;
		min-height: 0;
	}
	.info {
		display: grid;
		place-items: center;
		font-size: 1.3rem;
	}
	.muted {
		color: var(--muted);
	}
</style>
