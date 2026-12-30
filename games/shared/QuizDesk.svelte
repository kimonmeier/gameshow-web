<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Desk from './Desk.svelte';
	import type { useGame } from './game.svelte';
	import type { QuizView } from './quiz';

	/** Pult für alle Buzzer-Runden: Urteil, dann jeder Teil der Auflösung einzeln. */
	let {
		ctx,
		game,
		noun,
		next,
		open,
		children,
		extra,
		verdicts,
	}: {
		ctx: ClientContext;
		game: ReturnType<typeof useGame<QuizView>>;
		/** Mehrzahl der Aufgaben, etwa «Fragen». */
		noun: string;
		/** Der Knopf für die nächste Aufgabe, etwa «Nächste Frage». */
		next: string;
		/** Titel, solange geraten wird. */
		open: string;
		children?: Snippet;
		/** Weitere Knöpfe, solange geraten wird. */
		extra?: Snippet;
		/** Andere Urteile als Richtig und Falsch, nachdem jemand gebuzzert hat. */
		verdicts?: Snippet;
	} = $props();
	const view = $derived(game.view);
	const hidden = $derived(
		view.parts.map((label, at) => ({ label, at })).filter(({ at }) => !view.shown.includes(at)),
	);
	const verdict = $derived(view.right ? 'richtig' : 'falsch');
	const note = $derived.by(() => {
		if (view.step === 'buzzed') {
			return view.late
				? 'Die Zeit zum Antworten ist um. Du entscheidest.'
				: 'Trag ein, ob die Antwort stimmt. Noch sieht es niemand.';
		}
		if (view.step === 'judged' && !view.result) {
			return `Nur du weisst es: ${verdict}. Die Reihenfolge der Auflösung bestimmst du.`;
		}
		if (view.step === 'judged' || view.step === 'closed') return 'Zeig die Lösung, wann du willst.';
		if (!view.left && view.step !== 'open') return `Keine ${noun} mehr, gespielt wird bis ${view.toWin}`;
		return `Noch ${view.left} ${noun}, gespielt wird bis ${view.toWin}`;
	});
</script>

<Desk
	title={{
		waiting: 'Bereit für den Anfang',
		open,
		closed: 'Niemand hat gebuzzert',
		buzzed: `${game.name(view.answering)} antwortet`,
		judged: view.result
			? `${game.name(view.answering)} lag ${verdict}`
			: `${game.name(view.answering)} hat gebuzzert`,
		solved: `Runde ${view.number} ist aufgelöst`,
	}[view.step]}
	{note}
>
	{@render children?.()}
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			{#if verdicts}
				{@render verdicts()}
			{:else}
				<Button kind="good" onclick={() => ctx.send('JUDGE', true)}>Richtig</Button>
				<Button kind="bad" onclick={() => ctx.send('JUDGE', false)}>Falsch</Button>
			{/if}
		{:else if view.step === 'open'}
			{@render extra?.()}
			<Button onclick={() => ctx.send('CLOSE')}>Zeit beenden</Button>
		{:else if view.step === 'judged' || view.step === 'closed'}
			{#if view.canResume}
				<Button kind="main" onclick={() => ctx.send('RESUME')}>Weiterraten lassen</Button>
			{/if}
			{#if view.step === 'judged' && !view.result}
				<Button kind="main" onclick={() => ctx.send('RESULT')}>Ergebnis zeigen</Button>
			{/if}
			{#each hidden as { label, at } (at)}
				<Button kind="main" onclick={() => ctx.send('SHOW', at)}>{label} zeigen</Button>
			{/each}
			{#if hidden.length > 2}
				<Button onclick={() => ctx.send('SHOW')}>Alles zeigen</Button>
			{/if}
			<Button onclick={() => ctx.send('DRUM')}>Trommelwirbel</Button>
			{#if view.step === 'judged' && !view.result}
				<Button onclick={() => ctx.send('JUDGE', !view.right)}>
					Urteil
					{view.right ? 'auf falsch ändern' : 'auf richtig ändern'}
				</Button>
			{/if}
		{:else}
			<Button kind="main" onclick={() => ctx.send('NEXT')}>
				{view.left || view.step === 'waiting' ? next : `Spiel beenden, keine ${noun} mehr`}
			</Button>
		{/if}
	{/snippet}
</Desk>
