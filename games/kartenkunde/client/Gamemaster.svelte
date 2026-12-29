<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	/** Wer einen Marker hat, der noch nicht gezeigt ist. */
	const hidden = $derived(
		(view.results ?? []).filter(({ team, km }) => km !== null && !view.shown.includes(team)),
	);
	const note = $derived(
		{
			idle: `Noch ${view.left} Orte, gespielt wird bis ${view.toWin}`,
			search: `Festgelegt: ${view.locked.map(game.name).join(', ') || 'noch niemand'}`,
			closed: hidden.length
				? 'Alle sind fertig. Zeig die Marker einzeln, die Reihenfolge bestimmst du.'
				: 'Alle Marker sind zu sehen.',
			answer: 'Die Lösung ist zu sehen, die Distanzen noch nicht.',
			distances: `Noch ${view.left} Orte, gespielt wird bis ${view.toWin}`,
		}[view.step],
	);
</script>

<Desk title={view.question ?? 'Bereit für den ersten Ort'} {note}>
	{#if view.results}
		<ul>
			{#each view.results as { team, km } (team)}
				<li style="color: {game.team(team)?.color}">
					{game.label(team)}: {km === null ? 'kein Marker' : `${number(km)} km daneben`}
				</li>
			{/each}
		</ul>
	{/if}
	{#snippet actions()}
		{#if view.step === 'search'}
			<Button onclick={() => ctx.send('REVEAL')}>Zeit beenden</Button>
		{:else if view.step === 'closed' && hidden.length}
			{#each hidden as { team } (team)}
				<Button kind="main" onclick={() => ctx.send('SHOW', team)}>
					Marker von {game.label(team)} zeigen
				</Button>
			{/each}
		{:else if view.step === 'closed'}
			<Button kind="main" onclick={() => ctx.send('ANSWER')}>Lösung zeigen</Button>
		{:else if view.step === 'answer'}
			<Button kind="main" onclick={() => ctx.send('DISTANCES')}>Distanzen zeigen</Button>
		{:else}
			<Button kind="main" onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächster Ort' : 'Spiel beenden, keine Orte mehr'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		font-weight: 650;
	}
</style>
