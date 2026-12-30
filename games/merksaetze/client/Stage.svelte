<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const title = $derived(
		view.step === 'waiting'
			? 'Gleich gibt es etwas zu merken'
			: view.step === 'open'
				? 'Merkt euch jedes Wort'
				: 'Wort für Wort, bitte',
	);
	const recited = $derived(view.step !== 'open' && !!view.answering);
</script>

<Frame {title}>
	<p>
		{#each view.words as word, at (`${view.number}-${at}`)}
			<span
				class={[
					word === null && 'gone',
					recited && at < view.said && 'good',
					at === view.mistake && 'bad',
				]}
				style="--at: {at}"
			>
				{word ?? '····'}
			</span>{' '}
		{/each}
	</p>
	{#snippet footer()}<Outcome {game} none="Niemand hat sich getraut" points={2} />{/snippet}
</Frame>

<style>
	p {
		max-width: 26em;
		margin: 0;
		font-size: calc(var(--u) * 4.1);
		font-weight: 650;
		line-height: 1.55;
		text-wrap: balance;
	}
	span {
		display: inline-block;
		padding: 0 0.14em;
		border-radius: 0.2em;
		animation: appear 0.35s calc(var(--at) * 25ms) cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
		transition:
			color 0.3s,
			background 0.3s;
	}
	/* Der Text fliegt Wort für Wort davon. Alle Lücken sind gleich lang. */
	.gone {
		min-width: 2.4em;
		color: transparent;
		background: #2d2745;
		animation: vanish 0.4s calc(var(--at) * 18ms) ease-in backwards;
	}
	.good {
		color: #34d399;
		animation: hit 0.35s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.bad {
		background: #fb7185;
		color: #3f0713;
		animation: shake 0.5s;
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(0.6em);
		}
	}
	@keyframes vanish {
		from {
			color: #fff;
			background: none;
		}
		50% {
			transform: rotateX(90deg);
		}
	}
	@keyframes hit {
		from {
			transform: scale(1.3);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-0.2em);
		}
		40%,
		80% {
			transform: translateX(0.2em);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		span {
			animation: none !important;
		}
	}
</style>
