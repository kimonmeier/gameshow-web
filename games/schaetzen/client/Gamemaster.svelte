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
	title={view.question ?? 'Bereit für die erste Frage'}
	note={view.step === 'open'
		? `Abgegeben: ${view.locked.map(game.name).join(', ') || 'noch niemand'}`
		: `Noch ${view.left} Fragen, gespielt wird bis ${view.toWin}`}
>
	{#if view.answer !== null}
		<p>Lösung: <b>{number(view.answer, view.decimals)} {view.unit}</b></p>
	{/if}
	{#snippet actions()}
		{#if view.step === 'open'}
			<Button onclick={() => ctx.send('REVEAL')}>Jetzt aufdecken</Button>
		{:else}
			<Button kind="main" disabled={view.step === 'guesses'} onclick={() => ctx.send('NEXT')}>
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
