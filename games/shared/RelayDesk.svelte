<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Desk from './Desk.svelte';
	import type { useGame } from './game.svelte';
	import type { RelayView } from './relay';

	/** Pult für Spiele reihum. Die Einträge zum Anklicken liefert das Spiel. */
	let { ctx, game, noun, next, hint, open = true, children }: {
		ctx: ClientContext;
		game: ReturnType<typeof useGame<RelayView>>;
		/** Mehrzahl, etwa «Listen». */
		noun: string;
		next: string;
		/** Was beim Anklicken passiert. */
		hint: string;
		/** Nach der Runde lassen sich übrige Einträge aufdecken. */
		open?: boolean;
		children: Snippet;
	} = $props();
	const view = $derived(game.view);
	const title = $derived.by(() => {
		switch (view.step) {
			case 'waiting':
				return 'Bereit für den Anfang';
			case 'topic':
				return `Das Thema steht da, ${game.label(view.starter)} beginnt`;
			case 'turn':
				return view.late ? `Zeit um bei ${game.name(game.turn)}` : `${game.name(game.turn)} ist dran`;
			case 'failed':
				return `${game.name(view.loser)} ist raus`;
			case 'complete':
				return 'Alles gefunden, niemand verliert';
			default:
				return `Runde ${view.number} ist aufgelöst`;
		}
	});
	const note = $derived.by(() => {
		if (view.step === 'turn') return view.late ? 'Du entscheidest, ob es noch gilt.' : hint;
		if (view.step === 'failed' || view.step === 'complete') return 'Zeig das Ergebnis, wann du willst.';
		return `Noch ${view.left} ${noun}, gespielt wird bis ${view.toWin}`;
	});
</script>

<Desk {title} {note}>
	{@render children()}
	{#snippet actions()}
		{#if view.step === 'topic'}
			<Button kind="main" onclick={() => ctx.send('START')}>Uhr starten</Button>
		{:else if view.step === 'turn'}
			<Button kind="bad" onclick={() => ctx.send('FAIL')}>Falsch, doppelt oder zu spät</Button>
		{:else}
			{#if view.step === 'failed' || view.step === 'complete'}
				<Button kind="main" onclick={() => ctx.send('RESULT')}>Ergebnis zeigen</Button>
				<Button onclick={() => ctx.send('DRUM')}>Trommelwirbel</Button>
			{:else}
				<Button kind="main" onclick={() => ctx.send('NEXT')}>
					{view.left || view.step === 'waiting' ? next : 'Spiel beenden'}
				</Button>
			{/if}
			{#if open && view.step !== 'waiting' && view.taken.some((by, at) => !by && !view.opened.includes(at))}
				<Button onclick={() => ctx.send('OPEN')}>Rest aufdecken</Button>
			{/if}
		{/if}
	{/snippet}
</Desk>
