<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import Words from '../../shared/Words.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const marks = $derived((view.step === 'buzzed' || view.step === 'judged') && !view.result);
</script>

<QuizDesk
	{ctx}
	{game}
	noun="Texte"
	next="Nächster Text"
	open="Alle merken sich den Text"
>
	{#if view.words.length}
		<Words
			words={view.words}
			said={view.said}
			mistake={view.mistake}
			disabled={!marks}
			onsaid={(count) => ctx.send('SAID', count)}
		/>
		{#if marks}<p>Klick das letzte Wort an, das stimmte. Alle sehen, wie weit es reicht.</p>{/if}
	{/if}
	{#snippet verdicts()}
		{#if view.said < view.words.length}
			<Button kind="main" onclick={() => ctx.send('SAID', view.said + 1)}>
				«{view.words[view.said]}» stimmt
			</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>
				Fehler bei «{view.words[view.said]}»
			</Button>
		{:else}
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Doch ein Fehler</Button>
		{/if}
		<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Fehlerfrei</Button>
	{/snippet}
</QuizDesk>

<style>
	p {
		margin: 0.6rem 0 0;
		color: var(--muted);
	}
</style>
