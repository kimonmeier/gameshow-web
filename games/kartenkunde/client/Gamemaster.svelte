<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<Desk
	title={view.question ?? 'Bereit für den ersten Ort'}
	note={view.open
		? `Festgelegt: ${view.locked.map(game.name).join(', ') || 'noch niemand'}`
		: `Noch ${view.left} Orte, gespielt wird bis ${view.toWin}`}
>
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
		{#if view.open}
			<Button onclick={() => ctx.send('REVEAL')}>Jetzt auflösen</Button>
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
