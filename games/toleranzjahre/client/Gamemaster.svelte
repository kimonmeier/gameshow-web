<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const off = (year: number) => {
		const years = Math.abs(year - view.year!);
		return years ? `${years} ${years === 1 ? 'Jahr' : 'Jahre'} daneben` : 'genau richtig';
	};
</script>

<QuizDesk
	{ctx}
	{game}
	noun="Fragen"
	next="Nächste Frage"
	open={{
		tip: 'Die Teams tippen verdeckt',
		ready: 'Die Tipps stehen fest',
		grow: `Toleranz ± ${view.tolerance}`,
	}[view.phase]}
>
	{#if view.year !== null}
		<p>{view.question} Lösung: <b>{view.year}</b></p>
		<ul>
			{#each game.teams as { id } (id)}
				{const tip = $derived(view.tips.find(({ team }) => team === id))}
				<li>{game.label(id)}: {tip ? `${tip.year}, ${off(tip.year)}` : 'kein Tipp'}</li>
			{/each}
		</ul>
	{/if}
	{#snippet extra()}
		{#if view.phase !== 'grow'}
			<Button kind="main" onclick={() => ctx.send('START')}>
				{view.phase === 'tip' ? 'Tippen beenden, Toleranz starten' : 'Toleranz starten'}
			</Button>
		{/if}
	{/snippet}
</QuizDesk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
	ul {
		margin: 0.5rem 0 0;
		padding-left: 1.2rem;
	}
</style>
