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
	title={view.answering ? `${game.name(view.answering)} antwortet` : (view.country ?? 'Bereit')}
	note={view.mode === 'duel'
		? 'Buzzerfrage: Bei «Falsch» gewinnen die anderen.'
		: view.open
			? `Gewählt: ${view.picked.map(game.name).join(', ') || 'noch niemand'}`
			: `Frage ${view.number} von ${view.total}`}
>
	{#if view.correct !== null}
		<p>Richtig ist Flagge <b>{view.correct + 1}</b> (oben links ist 1).</p>
	{/if}
	{#snippet actions()}
		{#if view.answering}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else}
			<Button kind="main" disabled={view.open} onclick={() => ctx.send('NEXT')}>
				{view.number >= view.total ? 'Gleichstand: Buzzerfrage' : 'Nächste Frage'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	p {
		margin: 0;
	}
	b {
		color: #fcd34d;
	}
</style>
