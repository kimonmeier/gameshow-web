<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Words from '../../shared/Words.svelte';
	import { BETS, hits, WORDS } from '../bets';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const rivals = $derived(game.teams.find((team) => team.id !== view.reciters)?.id);
	const settled = $derived(view.counted && (view.betShown || view.bet === null));
	const wager = $derived(
		view.bet === null
			? 'keine Wette'
			: `${game.label(rivals)} wettet auf ${BETS[view.bet].from} bis ${BETS[view.bet].to}`,
	);
	const title = $derived.by(() => {
		switch (view.step) {
			case 'waiting':
				return 'Bereit für den Anfang';
			case 'bet':
				return view.placed ? 'Die Wette steht' : `${game.label(rivals)} wettet`;
			case 'recite':
				return view.late ? 'Die Zeit ist um' : `${game.label(view.reciters)} sagt auf`;
			default:
				return settled
					? `Runde ${view.number} von ${view.rounds} ist aufgelöst`
					: `Schluss nach ${view.said} von ${WORDS} Wörtern`;
		}
	});
	const note = $derived.by(() => {
		if (view.step === 'waiting') return `${view.rounds} Runden, die Seiten wechseln sich ab.`;
		if (view.step === 'recite') return `Klick das letzte Wort an, das stimmte. (${wager})`;
		if (view.step === 'done' && !settled)
			return view.bet === null
				? 'Es gab keine Wette.'
				: `${wager}, das ${hits(view.bet, view.said) ? 'stimmt' : 'stimmt nicht'}. Die Reihenfolge bestimmst du.`;
		return view.step === 'bet' ? `Bisher: ${wager}` : '';
	});
	const marks = $derived(
		view.step === 'recite' || (view.step === 'done' && !view.counted && !view.betShown),
	);
</script>

<Desk {title} {note}>
	{#if view.title}
		<p>{view.title}: <b>{view.given} …</b></p>
		<Words
			words={view.words}
			said={view.said}
			mistake={view.mistake}
			disabled={!marks}
			onsaid={(count) => ctx.send('SAID', count)}
		/>
	{/if}
	{#snippet actions()}
		{#if view.step === 'bet'}
			<Button kind="main" onclick={() => ctx.send('START')}>
				{view.placed ? 'Aufsagen lassen' : 'Ohne Wette aufsagen lassen'}
			</Button>
		{:else if view.step === 'recite'}
			{#if view.said < WORDS}
				<Button kind="main" onclick={() => ctx.send('SAID', view.said + 1)}>
					«{view.words[view.said]}» stimmt
				</Button>
				<Button kind="bad" onclick={() => ctx.send('END')}>Falsch oder Schluss</Button>
			{:else}
				<Button kind="good" onclick={() => ctx.send('END')}>Alles geschafft</Button>
			{/if}
		{:else}
			{#if view.step === 'waiting' || settled}
				<Button kind="main" onclick={() => ctx.send('NEXT')}>
					{view.left > 0 || view.step === 'waiting' ? 'Nächstes Lied' : 'Spiel beenden'}
				</Button>
			{:else}
				{#if !view.counted}
					<Button kind="main" onclick={() => ctx.send('COUNT')}>Wörter in Punkte umrechnen</Button>
				{/if}
				{#if !view.betShown && view.bet !== null}
					<Button kind="main" onclick={() => ctx.send('SHOWBET')}>Wette aufdecken</Button>
				{/if}
				<Button onclick={() => ctx.send('DRUM')}>Trommelwirbel</Button>
			{/if}
			{#if view.step === 'done' && !view.textShown && view.said < WORDS}
				<Button onclick={() => ctx.send('TEXT')}>Ganzen Text zeigen</Button>
			{/if}
		{/if}
	{/snippet}
</Desk>

<style>
	p {
		margin: 0 0 0.6rem;
	}
	b {
		color: #fcd34d;
	}
</style>
