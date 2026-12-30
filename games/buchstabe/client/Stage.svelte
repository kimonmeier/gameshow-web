<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import RelayStatus from '../../shared/RelayStatus.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
</script>

<Frame title={view.topic ? `Thema: ${view.topic}` : 'Gleich kommt das erste Thema'}>
	{#if view.topic}
		{#key view.number}
			<div class="alphabet">
				{#each letters as letter, at (letter)}
					{const by = $derived(view.taken[at])}
					<div
						class={[by && 'taken', view.blocked.includes(letter) && 'blocked']}
						style="--c: {game.color(by)}; --at: {at}"
					>
						{letter}
					</div>
				{/each}
			</div>
		{/key}
	{/if}
	{#snippet footer()}<RelayStatus {game} />{/snippet}
</Frame>

<style>
	.alphabet {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: calc(var(--u) * 1.1);
		width: calc(var(--u) * 74);
	}
	.alphabet div {
		display: grid;
		place-items: center;
		width: calc(var(--u) * 9);
		height: calc(var(--u) * 9);
		border: calc(var(--u) * 0.3) solid #6b4fa8;
		border-radius: calc(var(--u) * 1.4);
		background: #2d2745;
		font: 400 calc(var(--u) * 5) / 1 var(--font-show);
		animation: deal 0.45s calc(var(--at) * 25ms) cubic-bezier(0.2, 1.5, 0.4, 1) backwards;
	}
	.alphabet .blocked {
		border-color: #2a2440;
		background: none;
		color: #4a4168;
		text-decoration: line-through;
	}
	.alphabet .taken {
		border-color: var(--c);
		background: var(--c);
		color: #0f0d17;
		transform: scale(0.8) rotate(-6deg);
		animation: stamp 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes deal {
		from {
			opacity: 0;
			transform: translateY(-1em) rotate(12deg);
		}
	}
	@keyframes stamp {
		from {
			transform: scale(1.7) rotate(14deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.alphabet div {
			animation: none !important;
		}
	}
</style>
