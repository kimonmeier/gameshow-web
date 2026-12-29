<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const hint = $derived(view.hints[view.at]);
	const given = $derived(!!hint && (hint.open || !!hint.owner));
	const next = $derived(view.hints[view.at + 1]);
	const open = $derived.by(() => {
		if (view.phase === 'asked') return `Frage zu «${hint.label}» ist gestellt`;
		if (view.phase === 'answered') {
			return view.by
				? `${game.name(view.by)} lag bei der Frage ${view.correct ? 'richtig' : 'falsch'}`
				: 'Niemand wusste die Antwort';
		}
		if (view.at < 0) return 'Bereit für die erste Frage';
		return next ? 'Bereit für die nächste Frage' : 'Alle Hinweise sind verteilt';
	});
</script>

<QuizDesk {ctx} {game} noun="Begriffe" next="Nächster Begriff" {open}>
	{#if view.term}
		<p>Gesucht: <b>{view.term}</b></p>
		{#if view.question}<p>{view.question} <b>{view.answer}</b></p>{/if}
		<ol>
			{#each view.hints as { label, text, owner, open }, at (at)}
				<li class={[at === view.at && 'now']} style="--c: {game.team(owner)?.color ?? 'inherit'}">
					{label}: {text}
					{#if owner}<i>{game.label(owner)}</i>{:else if open}<i>alle</i>{/if}
				</li>
			{/each}
		</ol>
	{/if}
	{#snippet verdicts()}
		{#if view.phase === 'asked'}
			<Button kind="good" onclick={() => ctx.send('ANSWERED', true)}>Frage richtig</Button>
			<Button kind="bad" onclick={() => ctx.send('ANSWERED', false)}>Frage falsch</Button>
		{/if}
		<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Begriff richtig</Button>
		<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Begriff falsch</Button>
	{/snippet}
	{#snippet extra()}
		{#if view.phase === 'idle' && next}
			<Button kind="main" onclick={() => ctx.send('ASK')}>Frage zu «{next.label}» stellen</Button>
		{:else if view.phase === 'asked'}
			<Button onclick={() => ctx.send('NOBODY')}>Niemand weiss es</Button>
		{:else if view.phase === 'answered'}
			{#if !view.told}
				<Button kind="main" onclick={() => ctx.send('TELL')}>Richtig oder falsch zeigen</Button>
			{/if}
			{#if view.phase === 'answered' && !view.solved}
				<Button kind="main" onclick={() => ctx.send('ANSWER')}>Antwort zeigen</Button>
			{/if}
			{#if !given}
				<Button kind="main" onclick={() => ctx.send('HINT')}>Hinweis geben</Button>
			{/if}
		{/if}
	{/snippet}
</QuizDesk>

<style>
	p {
		margin: 0 0 0.4rem;
		font-size: 1.15rem;
	}
	b {
		color: #fcd34d;
	}
	ol {
		margin: 0;
		padding-left: 1.4rem;
		color: var(--muted);
	}
	.now {
		color: #ece9f7;
		font-weight: 650;
	}
	i {
		margin-left: 0.5rem;
		color: var(--c);
		font-style: normal;
		font-weight: 650;
	}
</style>
