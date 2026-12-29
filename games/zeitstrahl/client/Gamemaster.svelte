<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<Desk
	title={view.open
		? `${game.name(game.turn)} legt`
		: view.placed && !view.revealed
			? view.placed.late
				? 'Die Zeit ist um'
				: `${game.name(view.placed.by)} hat gelegt`
			: 'Bereit für die nächste Karte'}
	note="Reihe mit {view.row
		.length} Karten, noch {view.left} Ereignisse, gespielt wird bis {view.toWin}"
>
	{#if view.card}
		<p>{view.card.title}: <b>{view.card.year}</b></p>
		{#if view.placed && !view.revealed}
			<p>Das ist {view.placed.correct ? 'richtig' : 'falsch'}.</p>
		{/if}
	{/if}
	{#snippet actions()}
		{#if view.placed && !view.revealed}
			<Button kind="main" onclick={() => ctx.send('REVEAL')}>Aufdecken</Button>
		{:else}
			<Button kind="main" disabled={view.open} onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächste Karte' : 'Spiel beenden, keine Karten mehr'}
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
