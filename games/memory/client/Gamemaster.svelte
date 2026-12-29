<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const open = $derived(game.view.cards.filter((card) => card.open).length);
	const found = $derived(game.view.cards.filter((card) => card.owner).length / 2);
</script>

<Desk
	title={game.view.finished
		? 'Das Feld ist leer'
		: `${game.name(game.turn) || 'Niemand'} deckt auf`}
	note="{found} von {game.view.cards.length / 2} Paaren gefunden, noch {game.view.roundsLeft} {game
		.view.roundsLeft === 1
		? 'Runde'
		: 'Runden'}"
>
	{#snippet actions()}
		{#if game.view.finished && game.view.roundsLeft > 0}
			<Button kind="main" onclick={() => ctx.send('NEXT_ROUND')}>Nächste Runde austeilen</Button>
		{:else}
			<Button kind="main" disabled={open < 2 || !!game.view.last} onclick={() => ctx.send('CHECK')}>
				Auswerten
			</Button>
			<p>
				{open < 2
					? 'Sobald zwei Karten offen sind, löst du auf. Achte darauf, dass niemand redet.'
					: ''}
			</p>
		{/if}
	{/snippet}
</Desk>

<style>
	p {
		margin: 0;
		color: var(--muted);
	}
</style>
