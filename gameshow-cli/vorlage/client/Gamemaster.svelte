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
	title={view.answering ? `${game.name(view.answering)} antwortet` : (view.question ?? 'Bereit')}
	note="Noch {view.left} Fragen"
>
	{#if view.answer}<p>Antwort: <b>{view.answer}</b></p>{/if}
	{#snippet actions()}
		{#if view.answering}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else}
			<Button kind="main" disabled={view.open} onclick={() => ctx.send('NEXT')}
				>Nächste Frage</Button
			>
		{/if}
	{/snippet}
</Desk>
