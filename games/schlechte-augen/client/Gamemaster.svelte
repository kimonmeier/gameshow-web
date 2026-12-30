<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import { LAST } from '../levels';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<QuizDesk
	{ctx}
	{game}
	noun="Bilder"
	next="Nächstes Bild"
	open={view.level < LAST
		? `Das Bild wird schärfer, Stufe ${view.level + 1} von ${LAST + 1}`
		: 'Schärfer wird es nicht, bis du auflöst'}
>
	{#if view.answer}<p>{view.question} Lösung: <b>{view.answer}</b></p>{/if}
</QuizDesk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	b {
		color: #fcd34d;
	}
</style>
