<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import RelayDesk from '../../shared/RelayDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
</script>

<RelayDesk
	{ctx}
	{game}
	noun="Themen"
	next="Nächstes Thema"
	hint="Klick auf den Anfangsbuchstaben des Begriffs. Danach ist die andere Seite dran."
	open={false}
>
	{#if view.topic}
		<p>{view.topic}</p>
		<div class="letters">
			{#each letters as letter, at (letter)}
				{const by = $derived(view.taken[at])}
				<button
					type="button"
					class={[by && 'taken']}
					style="--c: {game.color(by)}"
					disabled={view.step !== 'turn' || !!by || view.blocked.includes(letter)}
					onclick={() => ctx.send('TAKE', at)}>{letter}</button
				>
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
	.letters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	button {
		width: 2.7rem;
		height: 2.7rem;
		border: 2px solid #4a4168;
		border-radius: 0.55rem;
		background: #2d2745;
		color: #ece9f7;
		font: 700 1.2rem var(--font-ui);
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		border-color: #fcd34d;
	}
	button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.taken:disabled {
		border-color: var(--c);
		background: var(--c);
		color: #0f0d17;
		opacity: 1;
	}
</style>
