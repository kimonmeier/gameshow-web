<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Flag from './Flag.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const solved = $derived(view.step === 'solved');
</script>

<div class="wrap">
	{#key solved}
		<h1
			class={[solved && 'solved']}
			style="color: {solved ? (game.team(view.winner)?.color ?? '#fcd34d') : 'inherit'}"
		>
			{#if solved}{view.country}{:else}{view.flag
					? 'Welches Land ist das?'
					: 'Gleich kommt die erste Flagge'}{/if}
		</h1>
	{/key}
	<div class="place">
		{#if view.flag}
			{#key view.flag}
				<div class={['big', view.step === 'rush' && 'tense', solved && 'done']}>
					<Flag src={ctx.url(view.flag)} />
				</div>
			{/key}
		{/if}
	</div>
	<div class="info">
		{#if solved}
			<span class="result">
				{view.right === null ? 'Niemand hat sie erkannt' : view.right ? 'Richtig!' : 'Falsch!'}
				{view.winner ? `Punkt für ${game.label(view.winner)}` : ''}
			</span>
		{:else if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else if view.step === 'closed'}
			<span class="result">Die Zeit ist um</span>
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) 3.4rem;
		gap: 0.4rem;
		/* Oben sitzt der Gamemaster, links und rechts die Kandidaten. Am Pult fehlt beides. */
		padding: calc(var(--gm, 0px) + 0.7rem) var(--side, 0px) 0;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.7rem, 7cqh, 3.8rem) / 1.1 var(--font-show);
	}
	.place {
		display: grid;
		place-items: center;
		min-height: 0;
		padding: 0.6rem 0;
	}
	/* So gross, wie 4:3 in den Rest passt. */
	.big {
		height: 100%;
		max-width: 100%;
		aspect-ratio: 4 / 3;
	}
	.tense {
		animation: tense 1.25s ease-in;
	}
	.done {
		animation: land 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.info {
		display: grid;
		place-items: center;
		--buzzed: 1.7rem;
		font-size: 1.4rem;
	}
	.solved,
	.result {
		animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes tense {
		to {
			transform: scale(0.94);
		}
	}
	@keyframes land {
		from {
			transform: scale(0.94);
		}
		40% {
			transform: scale(1.04);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}
</style>
