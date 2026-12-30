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

<QuizDesk
	{ctx}
	{game}
	noun="Aussagen"
	next="Nächste Aussage"
	open={view.started ? 'Die Antworten laufen' : 'Lies die Aussage vor'}
>
	{#if view.statement}
		<p><b>{view.statement}</b></p>
		<ol>
			{#each view.plan as answer, at (at)}
				<li class={[at === view.lie && 'lie', at < view.answers.length && 'shown']}>{answer}</li>
			{/each}
		</ol>
		{#if view.why}<p class="why">{view.why}</p>{/if}
	{/if}
	{#snippet extra()}
		{#if !view.started}
			<Button kind="main" onclick={() => ctx.send('START')}>Antworten starten</Button>
		{/if}
	{/snippet}
</QuizDesk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	ol {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.7rem 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: 0.3rem 0.9rem;
		border: 2px solid #3b3358;
		border-radius: 2rem;
		opacity: 0.6;
	}
	.shown {
		background: #3b3358;
		opacity: 1;
	}
	.lie {
		border-color: #fb7185;
		color: #fb7185;
		font-weight: 700;
	}
	.why {
		color: var(--muted);
		font-size: 1rem;
	}
</style>
