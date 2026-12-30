<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import { MAX_WORDS } from '../stakes';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const rivals = $derived(game.teams.find((team) => team.id !== view.redactors)?.id);
	const marked = $derived(view.secret?.marked ?? []);
	const editing = $derived(view.step === 'redact' || view.step === 'ready');
	const after = $derived(view.step === 'judged' || view.step === 'solved');
	const title = $derived.by(() => {
		switch (view.step) {
			case 'waiting':
				return 'Bereit für den Anfang';
			case 'redact':
				return `${game.label(view.redactors)} schwärzt`;
			case 'ready':
				return marked.length ? 'Fertig geschwärzt' : 'Noch ist kein Wort geschwärzt';
			case 'ask':
				return view.late ? 'Die Zeit ist um' : `${game.label(rivals)} antwortet`;
			case 'judged':
				return `Eingetragen: ${view.verdict ? 'Richtig' : 'Falsch'}`;
			default:
				return `Runde ${view.number} von ${view.rounds} ist aufgelöst`;
		}
	});
	const note = $derived.by(() => {
		if (editing) return 'Du kannst Wörter auch selbst schwärzen oder freigeben.';
		if (view.step === 'ask') return 'Trag ein, ob die Antwort stimmt. Noch sieht es niemand.';
		if (after) return 'Klick auf ein geschwärztes Wort deckt es auf. Die Reihenfolge bestimmst du.';
		return `${view.rounds} Runden, die Seiten wechseln sich ab.`;
	});
</script>

<Desk {title} {note}>
	{#if view.secret}
		<div class="words">
			{#each view.secret.words as word, at (at)}
				{const on = $derived(marked.includes(at))}
				<button
					type="button"
					class={[on && 'on', view.uncovered.includes(at) && 'back']}
					disabled={editing
						? !on && marked.length >= MAX_WORDS
						: !after || !on || view.uncovered.includes(at)}
					onclick={() => ctx.send(editing ? 'CHANGE' : 'UNCOVER', at)}>{word}</button
				>
			{/each}
		</div>
		<p>Antwort: <b>{view.secret.answer}</b></p>
	{/if}
	{#snippet actions()}
		{#if view.step === 'redact'}
			<Button kind="main" onclick={() => ctx.send('CLOSE')}>Schwärzen beenden</Button>
		{:else if view.step === 'ready'}
			<Button kind="main" disabled={!marked.length} onclick={() => ctx.send('ASK')}>
				Frage zeigen
			</Button>
		{:else if view.step === 'ask'}
			<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
		{:else}
			{#if view.step === 'judged'}
				<Button kind="main" onclick={() => ctx.send('RESULT')}>Ergebnis zeigen</Button>
				<Button onclick={() => ctx.send('DRUM')}>Trommelwirbel</Button>
				<Button onclick={() => ctx.send('JUDGE', !view.verdict)}>
					Doch {view.verdict ? 'falsch' : 'richtig'}
				</Button>
			{:else}
				<Button kind="main" onclick={() => ctx.send('NEXT')}>
					{view.left > 0 ? 'Nächste Frage' : 'Spiel beenden'}
				</Button>
			{/if}
			{#if after && !view.answer}
				<Button onclick={() => ctx.send('ANSWER')}>Antwort zeigen</Button>
			{/if}
		{/if}
	{/snippet}
</Desk>

<style>
	.words {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	button {
		padding: 0.35rem 0.65rem;
		border: 0;
		border-radius: 0.4rem;
		background: #e5dcc4;
		color: #1b1826;
		font: 600 1.15rem var(--font-ui);
		cursor: pointer;
	}
	button:disabled {
		cursor: default;
	}
	.on {
		background: #000;
		color: #c9b8f0;
		box-shadow: 0 0 0 2px #6b4fa8;
	}
	.back {
		background: #fcd34d;
		color: #1b1826;
	}
	p {
		margin: 0.7rem 0 0;
	}
	b {
		color: #34d399;
	}
</style>
