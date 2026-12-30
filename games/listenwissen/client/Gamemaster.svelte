<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import RelayDesk from '../../shared/RelayDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const can = $derived(!['waiting', 'topic'].includes(view.step));
</script>

<RelayDesk
	{ctx}
	{game}
	noun="Listen"
	next="Nächste Liste"
	hint="Klick an, was genannt wurde. Danach ist die andere Seite dran."
>
	{#if view.topic}
		<p>{view.topic}</p>
		<div class="entries">
			{#each view.entries as entry, at (at)}
				{const by = $derived(view.taken[at])}
				<button
					type="button"
					class={[by && 'taken', view.opened.includes(at) && 'opened']}
					style="--c: {game.color(by)}"
					disabled={!can || !!by || view.opened.includes(at)}
					onclick={() => ctx.send('TAKE', at)}
				>
					{entry}
					{#if view.also[at]}<small>auch {view.also[at]}</small>{/if}
				</button>
			{/each}
		</div>
	{/if}
</RelayDesk>

<style>
	p {
		margin: 0 0 0.6rem;
		font-size: 1.2rem;
		font-weight: 650;
	}
	.entries {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	button {
		padding: 0.5rem 0.8rem;
		border: 2px solid #4a4168;
		border-radius: 0.6rem;
		background: #2d2745;
		color: #ece9f7;
		font: 600 1.05rem var(--font-ui);
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		border-color: #fcd34d;
	}
	button:disabled {
		cursor: default;
	}
	small {
		display: block;
		color: var(--muted);
		font-weight: 400;
	}
	.taken {
		border-color: var(--c);
		background: var(--c);
		color: #0f0d17;
	}
	.taken small {
		color: inherit;
	}
	.opened {
		border-style: dashed;
		opacity: 0.6;
	}
</style>
