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
	title={{
		waiting: 'Bereit für die erste Flagge',
		open: 'Die Flagge ist zu sehen',
		closed: 'Die Zeit ist um',
		buzzed: `${game.name(view.answering)} antwortet`,
		rush: 'Gleich wird aufgelöst …',
		solved: `Flagge ${view.number} ist aufgelöst`,
	}[view.step]}
	note={view.step === 'buzzed'
		? 'Trag ein, ob die Antwort stimmt. Danach löst sich die Flagge auf.'
		: `Noch ${view.left} Flaggen, gespielt wird bis ${view.toWin}`}
>
	{#if view.country}
		<p>
			Lösung: <b>{view.country}</b>
			{#if view.twins.length}<small>Gleiche Flagge: {view.twins.join(', ')}</small>{/if}
		</p>
	{/if}
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else if view.step === 'open' || view.step === 'closed'}
			<Button kind={view.step === 'closed' ? 'main' : 'plain'} onclick={() => ctx.send('SKIP')}>
				Auflösen
			</Button>
		{:else}
			<Button kind="main" disabled={view.step === 'rush'} onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächste Flagge' : 'Spiel beenden, keine Flaggen mehr'}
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
	small {
		display: block;
		color: var(--muted);
	}
</style>
