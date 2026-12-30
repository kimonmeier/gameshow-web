<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<Frame
	title={view.step === 'waiting' ? 'Gleich suchen wir einen Vornamen' : 'Welchen Vornamen haben alle?'}
>
	<div class="people">
		{#each view.people as { url, name }, at (`${view.number}-${at}`)}
			<figure class={[url && 'open']}>
				<div class="card">
					<div class="back">?</div>
					{#if url}<img src={ctx.url(url)} alt="" />{/if}
				</div>
				<figcaption>
					{#if name}<span>{name}</span>{/if}
				</figcaption>
			</figure>
		{/each}
	</div>
	<div class="name">
		{#if view.name}<b>{view.name}</b>{/if}
	</div>
	{#snippet footer()}<Outcome {game} none="Niemand kam darauf" />{/snippet}
</Frame>

<style>
	.people {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: calc(var(--u) * 1.4);
		width: 100%;
	}
	figure {
		margin: 0;
		perspective: 40rem;
	}
	.card {
		position: relative;
		aspect-ratio: 4 / 5;
	}
	.back,
	img {
		position: absolute;
		inset: 0;
		border-radius: calc(var(--u) * 1.1);
	}
	.back {
		display: grid;
		place-items: center;
		border: calc(var(--u) * 0.3) dashed #3b3358;
		color: #6b5f96;
		font: 400 calc(var(--u) * 6) var(--font-show);
	}
	.open .back {
		animation: away 0.25s ease-in forwards;
	}
	img {
		width: 100%;
		height: 100%;
		border: calc(var(--u) * 0.35) solid #fff;
		object-fit: cover;
		animation: turn 0.55s 0.2s cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	figcaption {
		display: grid;
		align-items: start;
		height: 2.6em;
		margin-top: 0.4em;
		font-size: calc(var(--u) * 1.9);
		font-weight: 700;
		line-height: 1.2;
		text-wrap: balance;
	}
	figcaption span {
		animation: rise 0.45s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.name {
		height: calc(var(--u) * 7);
	}
	.name b {
		display: block;
		color: #34d399;
		font: 400 calc(var(--u) * 6.4) / 1.1 var(--font-show);
		animation: pop 0.6s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	@keyframes away {
		to {
			opacity: 0;
			transform: rotateY(90deg);
		}
	}
	@keyframes turn {
		from {
			opacity: 0;
			transform: rotateY(-90deg);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(0.6em);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.5);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
		.open .back {
			opacity: 0;
		}
	}
</style>
