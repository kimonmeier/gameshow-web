<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Photo from './Photo.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<Desk
	title={view.answering
		? `${game.name(view.answering)} antwortet`
		: view.running
			? 'Das Foto deckt sich auf'
			: 'Bereit für das nächste Gesicht'}
	note={view.answering
		? 'Die Spieler sehen das ganze Bild erst mit deinem Entscheid.'
		: `Noch ${view.left} Gesichter, gespielt wird bis ${view.toWin}`}
>
	<div class="row">
		<div class="small"><Photo {ctx} tiles={view.tiles} /></div>
		{#if view.name}<p>Lösung: <b>{view.name}</b></p>{/if}
	</div>
	{#snippet actions()}
		{#if view.answering}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Bestätigen</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Ablehnen</Button>
		{:else if view.running}
			<Button onclick={() => ctx.send('SKIP')}>Auflösen</Button>
		{:else}
			<Button kind="main" onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächstes Gesicht' : 'Spiel beenden, keine Gesichter mehr'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: 1.2rem;
	}
	.small {
		width: 13rem;
		height: 13rem;
	}
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
</style>
