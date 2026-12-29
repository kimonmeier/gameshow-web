<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	// Bühne und Spieler sehen dieselbe Ansicht. Wer schaut, steht in ctx.role und ctx.me.
	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<div class="wrap">
	<h1>{view.question ?? 'Gleich kommt die erste Frage'}</h1>
	{#if view.answering}
		<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
	{:else if view.answer}
		<p>{view.answer}</p>
	{/if}
</div>

<style>
	.wrap {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 2rem;
		height: 100%;
		text-align: center;
	}
	h1,
	p {
		margin: 0;
		font: 400 clamp(1.8rem, 11cqh, 4.5rem) / 1.15 var(--font-show);
		text-wrap: balance;
	}
	p {
		color: #fcd34d;
	}
</style>
