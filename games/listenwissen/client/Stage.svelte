<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import RelayStatus from '../../shared/RelayStatus.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const found = $derived(view.taken.filter(Boolean).length);
	const columns = $derived(view.entries.length > 12 ? 4 : view.entries.length > 4 ? 3 : 2);
</script>

<Frame title={view.topic ?? 'Gleich kommt die erste Liste'}>
	{#if view.entries.length}
		<div class="count">
			{#key found}<b>{found}</b>{/key} von {view.entries.length} gefunden
		</div>
		<div class="grid" style="--columns: {columns}">
			{#each view.entries as entry, at (`${view.number}-${at}`)}
				{const by = $derived(view.taken[at])}
				<div class={['entry', entry && 'open', by && 'taken']} style="--c: {game.color(by)}; --at: {at}">
					{#if entry}
						<span>{entry}</span>
						{#if by}<small>{game.name(by)}</small>{/if}
					{:else}
						<em>?</em>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
	{#snippet footer()}<RelayStatus {game} />{/snippet}
</Frame>

<style>
	.count {
		color: #b9b2d6;
		font-weight: 650;
	}
	.count b {
		display: inline-block;
		color: #fcd34d;
		font: 400 1.5em/1 var(--font-show);
		animation: pop 0.4s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: calc(var(--u) * 0.9);
		width: 100%;
	}
	.entry {
		display: grid;
		align-content: center;
		height: calc(var(--u) * 7);
		padding: 0 0.6em;
		border: calc(var(--u) * 0.25) solid #3b3358;
		border-radius: 0.6em;
		background: #17142699;
		line-height: 1.15;
		animation: deal 0.45s calc(var(--at) * 40ms) cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	em {
		color: #6b5f96;
		font: 400 1.5em/1 var(--font-show);
	}
	/* Aufgedeckt nach der Runde: gestrichelt, niemand hat es genannt. */
	.open {
		border-style: dashed;
		border-color: #8f86b5;
		animation: flip 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.taken {
		border-style: solid;
		border-color: var(--c);
		background: var(--c);
		color: #0f0d17;
	}
	span {
		font-weight: 700;
		text-wrap: balance;
	}
	small {
		font-size: 0.68em;
		opacity: 0.75;
	}
	@keyframes pop {
		from {
			transform: scale(1.8);
		}
	}
	@keyframes deal {
		from {
			opacity: 0;
			transform: translateY(1.2em) scale(0.85);
		}
	}
	@keyframes flip {
		from {
			transform: perspective(30rem) rotateX(-90deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
