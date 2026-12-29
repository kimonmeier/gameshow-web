<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Letter from './Letter.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const solved = $derived(view.step === 'solved');
	/** Jeder Buchstabe behält sein Element, darum bewegt sich nur der neue. */
	const letters = $derived([...view.text].map((char, at) => ({ char, id: view.order[at] })));
	const newest = $derived(Math.max(-1, ...view.order));
	/** Aufgelöst kommen die Leerzeichen dazu. */
	const word = $derived([...(view.word ?? '')]);
</script>

<div class="wrap">
	<h1>{view.hint ?? 'Gleich kommt der erste Hinweis'}</h1>
	{#key view.hint}
		<p
			class={['word', solved && 'solved', solved && view.winner && 'won']}
			style="--c: {game.team(view.winner)?.color ?? '#ece9f7'}; --n: {Math.max(
				view.text.length,
				6,
			)}"
			aria-label={view.text}
		>
			{#if solved}
				{#each word as char, at (at)}<span class="jump" style="--at: {at}">{char}</span>{/each}
			{:else if view.step !== 'waiting'}
				{#each letters as { char, id } (id)}<Letter
						{char}
						scramble={view.step === 'rush'}
						last={id === newest}
					/>{:else}<i class="start"></i>{/each}
			{/if}
		</p>
	{/key}
	<div class="info">
		{#if solved}
			<span class="result">
				{view.right === null ? 'Niemand hat es erkannt' : view.right ? 'Richtig!' : 'Falsch!'}
				{view.winner ? `Punkt für ${game.label(view.winner)}` : ''}
			</span>
		{:else if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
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
		transition: font-size 0.2s;
	}
	.solved {
		color: var(--c);
	}
	.jump {
		display: inline-block;
		white-space: pre;
	}
	/* Eine Welle läuft durch das fertige Wort. */
	.won .jump {
		animation: jump 0.55s cubic-bezier(0.3, 1.5, 0.5, 1) calc(var(--at) * 45ms);
	}
	.start {
		display: inline-block;
		width: 0.07em;
		height: 0.85em;
		border-radius: 0.04em;
		background: #fcd34d;
		vertical-align: -0.08em;
		animation: blink 0.9s steps(1) infinite;
	}
	.info {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem 1.5rem;
		font-size: 1.3rem;
	}
	.result {
		animation: rise 0.4s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	@keyframes jump {
		40% {
			transform: translateY(-0.22em) scale(1.08);
		}
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(1rem);
		}
	}
</style>
