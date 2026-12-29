<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Photo from './Photo.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const solved = $derived(view.step === 'solved');
</script>

<div class="wrap">
	<div class="picture">
		{#key view.number}<Photo {ctx} tiles={view.tiles} whole={solved} />{/key}
	</div>
	<!-- Nur eine Zeile, damit das Gesicht so gross wie möglich ist. -->
	<div class="line">
		{#if solved}
			<h1 class="pop" style="color: {game.team(view.winner)?.color ?? '#fcd34d'}">{view.name}</h1>
			<span class="pop">
				{view.right === null ? 'Niemand hat es erkannt' : view.right ? 'Richtig!' : 'Falsch!'}
				{view.winner ? `Punkt für ${game.label(view.winner)}` : ''}
			</span>
		{:else if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else}
			<h1>Wer steckt dahinter?</h1>
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: minmax(0, 1fr) 3.6rem;
		gap: 0.5rem;
		/* Oben sitzt der Gamemaster, links und rechts die Kandidaten. Am Pult fehlt beides. */
		padding: calc(var(--gm, 0px) + 0.8rem) var(--side, 0px) 0;
		width: 100%;
		height: 100%;
	}
	.picture {
		display: grid;
		place-items: center;
		min-height: 0;
	}
	.line {
		--buzzed: 1.7rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem 1.4rem;
		font-size: 1.3rem;
		white-space: nowrap;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.5rem, 6cqh, 3rem) / 1.15 var(--font-show);
	}
	.pop {
		animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}
</style>
