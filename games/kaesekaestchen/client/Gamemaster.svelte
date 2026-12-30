<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const title = $derived.by(() => {
		switch (view.step) {
			case 'waiting':
				return 'Bereit für den Anfang';
			case 'ready':
				return `Das Feld liegt bereit, ${game.label(view.starter)} beginnt`;
			case 'play':
				return view.late ? `Zeit um bei ${game.name(game.turn)}` : `${game.name(game.turn)} ist dran`;
			case 'decided':
				return `${game.label(view.ahead)} hat die Runde gewonnen`;
			default:
				return `Runde ${view.number} ist aufgelöst`;
		}
	});
	const note = $derived.by(() => {
		if (view.step === 'play')
			return view.late
				? 'Du entscheidest, ob die Runde verloren ist.'
				: game.teams
						.map(({ id }) => `${game.label(id)} ${view.boxes.filter((box) => box === id).length}`)
						.join(', ') + `, gebraucht werden ${Math.ceil(view.boxes.length / 2)} Kästchen`;
		if (view.step === 'decided') return 'Zeig das Ergebnis, wann du willst.';
		return `Gespielt wird auf ${view.toWin} gewonnene Runden.`;
	});
</script>

<Desk {title} {note}>
	{#snippet actions()}
		{#if view.step === 'ready'}
			<Button kind="main" onclick={() => ctx.send('START')}>Uhr starten</Button>
		{:else if view.step === 'play'}
			<Button kind="bad" disabled={!view.late} onclick={() => ctx.send('LOST')}>
				Runde verloren
			</Button>
			<Button disabled={!view.late} onclick={() => ctx.send('AGAIN')}>Nochmals Zeit geben</Button>
		{:else if view.step === 'decided'}
			<Button kind="main" onclick={() => ctx.send('RESULT')}>Ergebnis zeigen</Button>
			<Button onclick={() => ctx.send('DRUM')}>Trommelwirbel</Button>
		{:else}
			<Button kind="main" onclick={() => ctx.send('NEXT')}>
				{view.over ? 'Spiel beenden' : 'Nächste Runde'}
			</Button>
		{/if}
	{/snippet}
</Desk>
