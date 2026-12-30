<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const digits = $derived(view.year === null ? ['?', '?', '?', '?'] : [...String(view.year)]);
</script>

<Frame title={view.step === 'waiting' ? 'Gleich suchen wir ein Jahr' : 'Welches Jahr suchen wir?'}>
	<ol>
		{#each view.hints as hint, at (`${view.number}-${at}`)}
			<li
				class={[
					hint && 'open',
					at >= view.count && hint && 'late',
					view.step === 'open' && at === view.count && 'next',
				]}
			>
				<b>{at + 1}</b>
				{#if hint}<span>{hint}</span>{/if}
			</li>
		{/each}
	</ol>
	<div class={['year', view.year !== null && 'known']} aria-label={String(view.year ?? '')}>
		{#each digits as digit, at (`${at}-${digit}`)}<i style="--at: {at}">{digit}</i>{/each}
	</div>
	{#snippet footer()}<Outcome {game} />{/snippet}
</Frame>

<style>
	ol {
		display: grid;
		gap: 0.35em;
		width: 100%;
		max-width: 34em;
		font-size: calc(var(--u) * 2.7);
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: left;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.9em;
		height: 2.1em;
		padding: 0 1em;
		border: 2px solid #3b3358;
		border-radius: 0.6em;
		background: #17142699;
		transition:
			background 0.3s,
			border-color 0.3s;
	}
	li b {
		color: #8f86b5;
		font: 400 1.1em/1 var(--font-show);
	}
	.open {
		border-color: #a78bfa;
		background: #2d2745;
	}
	.late {
		border-color: #3b3358;
		opacity: 0.75;
	}
	.next {
		border-color: #fcd34d;
		animation: wait 1.4s ease-in-out infinite;
	}
	li span {
		animation: slide 0.45s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.year {
		display: flex;
		gap: calc(var(--u) * 0.8);
	}
	i {
		display: grid;
		place-items: center;
		width: 1.15em;
		height: 1.45em;
		border-radius: 0.18em;
		background: #2d2745;
		color: #8f86b5;
		font: 400 calc(var(--u) * 6.6) / 1 var(--font-show);
	}
	.known i {
		background: #fcd34d;
		color: #1a1405;
		animation: turn 0.5s calc(var(--at) * 0.22s) cubic-bezier(0.2, 1.5, 0.4, 1) backwards;
	}
	@keyframes slide {
		from {
			opacity: 0;
			transform: translateX(-2em);
		}
	}
	@keyframes turn {
		from {
			opacity: 0;
			transform: perspective(30rem) rotateX(-90deg);
		}
	}
	@keyframes wait {
		50% {
			border-color: #fcd34d55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.next,
		.known i {
			animation: none;
		}
	}
</style>
