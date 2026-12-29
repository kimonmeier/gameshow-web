<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';
	import { words } from '../story';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const lead = $derived(words(view.script?.lead ?? ''));
	const question = $derived(words(view.script?.question ?? ''));
	const read = $derived(words(view.lead).length + words(view.question).length);
</script>

<QuizDesk
	{ctx}
	{game}
	noun={view.rest ? 'Fragen in dieser Geschichte' : 'Geschichten'}
	next={view.rest ? 'Weiterlesen' : 'Neue Geschichte'}
	open="Lies vor, der Text läuft mit"
>
	{#if view.script}
		<p class="script">
			{#each lead as word, at (at)}<span class={[at < read && 'read']}>{word}</span>{' '}{/each}
			{#each question as word, at (at)}
				<b class={[at + lead.length < read && 'read']}>{word}</b>{' '}
			{/each}
		</p>
		<p>Lösung: <strong>{view.answer}</strong></p>
		{#if view.trap}<p class="trap">Falle: {view.trap}</p>{/if}
	{/if}
</QuizDesk>

<style>
	p {
		margin: 0 0 0.5rem;
		font-size: 1.15rem;
	}
	.script {
		font-size: 1.35rem;
		line-height: 1.6;
	}
	.script b {
		color: #fcd34d;
	}
	.script .read {
		opacity: 0.45;
	}
	strong {
		color: #34d399;
	}
	.trap {
		color: var(--muted);
	}
</style>
