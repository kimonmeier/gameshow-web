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
	title={{
		waiting: 'Bereit für das erste Gesicht',
		open: 'Das Foto deckt sich auf',
		buzzed: `${game.name(view.answering)} antwortet`,
		rush: 'Der Rest dreht sich um …',
		solved: 'Bereit für das nächste Gesicht',
	}[view.step]}
	note={view.step === 'buzzed'
		? 'Trag ein, ob die Antwort stimmt. Danach deckt sich der Rest schnell auf.'
		: `Noch ${view.left} Gesichter, gespielt wird bis ${view.toWin}`}
>
	<div class="row">
		<div class="small"><Photo {ctx} tiles={view.tiles} whole={view.step === 'solved'} /></div>
		{#if view.name}<p>Lösung: <b>{view.name}</b></p>{/if}
	</div>
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else if view.step === 'open'}
			<Button onclick={() => ctx.send('SKIP')}>Auflösen</Button>
		{:else}
			<Button kind="main" disabled={view.step === 'rush'} onclick={() => ctx.send('NEXT')}>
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
