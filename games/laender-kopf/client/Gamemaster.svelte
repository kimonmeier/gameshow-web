<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import QuizDesk from '../../shared/QuizDesk.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<QuizDesk
	{ctx}
	{game}
	noun="Länder"
	next="Nächstes Land"
	open={view.complete ? 'Der Umriss ist fertig' : 'Der Umriss zeichnet sich'}
>
	{#if view.name}<p>Lösung: <b>{view.name}</b></p>{/if}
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
