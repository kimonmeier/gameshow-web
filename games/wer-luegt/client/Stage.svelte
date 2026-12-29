<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const current = $derived(view.answers.length - 1);
	const caught = $derived(view.lie !== null);
	/** Gross steht die laufende Antwort, nach der Auflösung die Lüge. */
	const big = $derived(view.lie ?? current);
</script>

<div class="wrap">
	{#key view.number}
		<h1 class={[view.statement && 'in']}>{view.statement ?? 'Gleich kommt die erste Aussage'}</h1>
	{/key}
	<div class="middle">
		{#if big >= 0}
			{#key `${view.number}-${big}-${caught}`}
				<p class={['big', caught && 'lie']}>{view.answers[big]}</p>
			{/key}
			{#if caught}<b class="stamp">gelogen</b>{/if}
		{:else if view.step === 'open'}
			<p class="ready">Hört gut zu …</p>
		{/if}
	</div>
	<p class="why">{#if view.why}<span>{view.why}</span>{/if}</p>
	<div class="chips">
		{#each view.answers as answer, at (`${view.number}-${at}`)}
			{#if at !== big}
				<span class={[caught && (at < big ? 'true' : 'rest')]} style="--at: {at}">{answer}</span>
			{/if}
		{/each}
	</div>
	<Outcome {game} none="Niemand hat sie erwischt" />
</div>

<style>
	.wrap {
		container-type: inline-size;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto auto auto;
		gap: 0.5rem;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1,
	p {
		margin: 0;
	}
	h1 {
		font: 400 clamp(1.4rem, 4cqi, 3.2rem) / 1.15 var(--font-show);
		text-wrap: balance;
	}
	.in {
		animation: drop 0.5s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.middle {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 0;
	}
	.big {
		font: 400 clamp(1.8rem, 7.5cqi, 6.4rem) / 1.05 var(--font-show);
		text-wrap: balance;
		animation: flip 0.45s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.lie {
		color: #fb7185;
		animation: shake 0.6s ease-in-out;
	}
	.stamp {
		position: absolute;
		right: 12%;
		bottom: 4%;
		padding: 0.1em 0.6em;
		border: 0.18em solid #fb7185;
		border-radius: 0.4em;
		color: #fb7185;
		font: 400 clamp(1rem, 3cqi, 2.6rem) / 1.2 var(--font-show);
		rotate: -9deg;
		animation: stamp 0.4s 0.35s cubic-bezier(0.3, 1.5, 0.5, 1) backwards;
	}
	.ready {
		color: #8f86b5;
		font-size: clamp(1rem, 2.6cqi, 2rem);
		animation: breathe 1.6s ease-in-out infinite;
	}
	.why {
		min-height: 1.5em;
		color: #d9d3f0;
		font-size: clamp(0.8rem, 2cqi, 1.5rem);
	}
	.why span {
		display: block;
		animation: drop 0.4s ease-out;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.4rem 0.6rem;
		min-height: 2.4rem;
	}
	.chips span {
		padding: 0.2em 0.9em;
		border-radius: 2em;
		background: #2d2745;
		font-size: clamp(0.7rem, 1.7cqi, 1.3rem);
		animation: drop 0.35s ease-out;
		transition:
			background 0.3s calc(var(--at) * 0.12s),
			color 0.3s calc(var(--at) * 0.12s);
	}
	.chips .true {
		background: #34d399;
		color: #022c22;
	}
	.chips .rest {
		opacity: 0.6;
	}
	@keyframes flip {
		from {
			opacity: 0;
			transform: perspective(50rem) rotateX(-80deg) scale(0.8);
		}
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-0.8em);
		}
	}
	@keyframes stamp {
		from {
			opacity: 0;
			transform: scale(2.6);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-2%) rotate(-1.5deg);
		}
		40%,
		80% {
			transform: translateX(2%) rotate(1.5deg);
		}
	}
	@keyframes breathe {
		50% {
			opacity: 0.4;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.big,
		.stamp,
		.ready {
			animation: none;
		}
	}
</style>
