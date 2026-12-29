<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const hidden = $derived(
		view.step === 'closed' ? view.guesses.filter(({ player }) => !view.shown.includes(player)) : [],
	);
</script>

<Desk
	title={view.question ?? 'Bereit für die erste Frage'}
	note={view.step === 'open'
		? `Abgegeben: ${view.locked.map(game.name).join(', ') || 'noch niemand'}`
		: view.step === 'closed'
			? hidden.length
				? 'Alle sind fertig. Zeig die Schätzungen einzeln, die Reihenfolge bestimmst du.'
				: 'Alle Schätzungen sind zu sehen.'
			: `Noch ${view.left} Fragen, gespielt wird bis ${view.toWin}`}
>
	{#if view.answer !== null}
		<p>Lösung: <b>{number(view.answer, view.decimals)} {view.unit}</b></p>
	{/if}
	{#each view.guesses as { player, value } (player)}
		<p style="color: {game.color(player)}">{game.name(player)}: {number(value, view.decimals)}</p>
	{/each}
	{#snippet actions()}
		{#if view.step === 'open'}
			<Button onclick={() => ctx.send('CLOSE')}>Zeit beenden</Button>
		{:else if hidden.length}
			{#each hidden as { player } (player)}
				<Button kind="main" onclick={() => ctx.send('SHOW', player)}>
					Schätzung von {game.name(player)} zeigen
				</Button>
			{/each}
		{:else if view.step === 'closed'}
			<Button kind="main" onclick={() => ctx.send('ANSWER')}>Lösung zeigen</Button>
		{:else}
			<Button kind="main" onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächste Frage' : 'Spiel beenden, keine Fragen mehr'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
</style>
