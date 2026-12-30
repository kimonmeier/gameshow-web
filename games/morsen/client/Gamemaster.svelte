<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';
	import Signs from './Signs.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

{#snippet replay()}
	<Button onclick={() => ctx.send('REPLAY')}>Nochmals abspielen</Button>
{/snippet}

<QuizDesk
	{ctx}
	{game}
	noun="Wörter"
	next="Nächstes Wort"
	open="Das Wort wird gemorst"
	extra={replay}
>
	{#if view.word}
		<p>Lösung: <b>{view.word}</b></p>
		<p class="codes">
			{#each view.codes ?? [] as code, at (at)}<span>{view.word[at]} <Signs {code} /></span>{/each}
		</p>
		{#if view.shown.includes(0)}{@render replay()}{/if}
	{/if}
</QuizDesk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
	.codes {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1.2rem;
		margin: 0.4rem 0 0.8rem;
		color: var(--muted);
	}
</style>
