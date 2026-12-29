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
	title={view.step === 'buzzed'
		? `${game.name(view.answering)} antwortet`
		: (view.hint ?? 'Bereit')}
	note={{
		waiting: `Noch ${view.left} Wörter, gespielt wird bis ${view.toWin}`,
		open: `Sichtbar: ${view.text || 'noch nichts'}`,
		buzzed: 'Trag ein, ob die Antwort stimmt. Danach löst sich das Wort schnell auf.',
		rush: 'Das Wort löst sich auf …',
		solved: `Noch ${view.left} Wörter, gespielt wird bis ${view.toWin}`,
	}[view.step]}
>
	{#if view.word}<p>Lösung: <b>{view.word}</b></p>{/if}
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else if view.step === 'open'}
			<Button onclick={() => ctx.send('SKIP')}>Auflösen</Button>
		{:else}
			<Button kind="main" disabled={view.step === 'rush'} onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächstes Wort' : 'Spiel beenden, keine Wörter mehr'}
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
