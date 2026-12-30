<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<QuizDesk {ctx} {game} noun="Jahre" next="Nächstes Jahr" open="Hinweis {view.count} von 5 ist zu sehen">
	{#if view.year !== null}
		<p>Lösung: <b>{view.year}</b></p>
		<ol>
			{#each view.hints as hint, at (at)}<li class={[at < view.count && 'shown']}>{hint}</li>{/each}
		</ol>
	{/if}
	{#snippet extra()}
		{#if view.count < 5}
			<Button kind="main" onclick={() => ctx.send('HINT')}>Nächster Hinweis</Button>
		{/if}
	{/snippet}
</QuizDesk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
	ol {
		margin: 0.5rem 0 0;
		padding-left: 1.4rem;
		color: var(--muted);
	}
	.shown {
		color: #ece9f7;
		font-weight: 650;
	}
</style>
