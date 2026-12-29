<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import type { View } from '../server';
	import { words } from '../story';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const lead = $derived(words(view.lead));
	const question = $derived(words(view.question));
	const interrupted = $derived(!view.complete && view.step !== 'open' && question.length > 0);
</script>

<Frame title={view.title ?? 'Gleich beginnt die Geschichte'}>
	{#key view.number}
		<p class={['lead', question.length && 'past']}>
			{#each lead as word, at (at)}<span>{word}</span>{' '}{/each}
		</p>
		<p class="question">
			{#each question as word, at (at)}<span>{word}</span>{' '}{/each}{#if interrupted}<i>…</i>{/if}
		</p>
	{/key}
	{#if view.answer}<b>{view.answer}</b>{/if}
	{#if view.trap}<p class="trap">{view.trap}</p>{/if}
	{#snippet footer()}<Outcome {game} />{/snippet}
</Frame>

<style>
	p {
		max-width: 32em;
		margin: 0;
		line-height: 1.4;
		text-wrap: balance;
	}
	.lead {
		font-size: calc(var(--u) * 3);
		transition:
			opacity 0.4s,
			font-size 0.4s;
	}
	/* Sobald die Frage läuft, tritt die Erzählung zurück. */
	.past {
		opacity: 0.5;
		font-size: calc(var(--u) * 2);
	}
	.question {
		max-width: 24em;
		color: #fcd34d;
		font-size: calc(var(--u) * 4);
		font-weight: 700;
		line-height: 1.25;
	}
	p span {
		display: inline-block;
		animation: word 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	i {
		color: #fb7185;
		font-style: normal;
	}
	b {
		color: #34d399;
		font: 400 calc(var(--u) * 5) / 1.1 var(--font-show);
		animation: pop 0.5s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.trap {
		color: #d9d3f0;
		animation: word 0.4s ease-out;
	}
	@keyframes word {
		from {
			opacity: 0;
			transform: translateY(0.5em);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		p span,
		b {
			animation: none;
		}
	}
</style>
