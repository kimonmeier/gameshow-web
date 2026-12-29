<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<div class="wrap">
	<h1>{view.hint ?? 'Gleich kommt der erste Hinweis'}</h1>
	<p
		class={['word', view.solved && 'solved']}
		style="--c: {game.team(view.winner)?.color ?? '#ece9f7'}; --n: {Math.max(view.text.length, 6)}"
	>
		{view.text}
	</p>
	<div class="info">
		{#if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else if view.solved}
			<span>{view.winner ? `Punkt für ${game.label(view.winner)}` : 'Niemand hat es erkannt'}</span>
		{:else}
			{#each view.out as team (team)}
				<span class="muted">{game.label(team)} ist für dieses Wort raus</span>
			{/each}
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto 1fr 5rem;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.5rem, 6cqh, 3.4rem) / 1.15 var(--font-show);
		text-wrap: balance;
	}
	.word {
		align-self: center;
		margin: 0;
		font: 400 min(34cqh, calc(150cqw / var(--n))) / 1.1 var(--font-show);
		letter-spacing: 0.03em;
		overflow-wrap: anywhere;
	}
	.solved {
		color: var(--c);
	}
	.info {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem 1.5rem;
		font-size: 1.3rem;
	}
	.muted {
		color: var(--muted);
	}
</style>
