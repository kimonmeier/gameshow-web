<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import { ICONS } from '../motifs';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const mine = $derived(ctx.me !== null && game.turn === ctx.me && !game.paused);
	const busy = $derived(game.view.cards.filter((card) => card.open).length === 2);
</script>

<div class="wrap">
	<div
		class="board"
		style="--cols: {game.view.columns}; --rows: {game.view.cards.length / game.view.columns}"
	>
		{#each game.view.cards as card, at (at)}
			<button
				class={[
					card.face && 'up',
					card.open && 'open',
					card.open && game.view.last === 'miss' && 'miss',
					card.owner && 'owned',
				]}
				type="button"
				style="--c: {game.team(card.owner)?.color ?? 'transparent'}"
				disabled={!mine || busy || !!card.face}
				aria-label={card.face ? `Karte ${at + 1}, offen` : `Karte ${at + 1}`}
				onclick={() => ctx.send('FLIP', at)}
			>
				{#if card.face}
					{#if 'icon' in card.face}
						{@html ICONS[card.face.icon]}
					{:else}
						<img src={ctx.url(card.face.url)} alt="" />
					{/if}
				{:else}
					{at + 1}
				{/if}
			</button>
		{/each}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		container-type: size;
	}
	.board {
		--gap: 1.6cqmin;
		--cell: min(
			calc((100cqw - var(--gap) * (var(--cols) - 1)) / var(--cols)),
			calc((100cqh - var(--gap) * (var(--rows) - 1)) / var(--rows))
		);
		display: grid;
		grid-template-columns: repeat(var(--cols), var(--cell));
		grid-auto-rows: var(--cell);
		gap: var(--gap);
	}
	button {
		display: grid;
		place-items: center;
		overflow: hidden;
		padding: 0;
		border: 2px solid #6b4fa8;
		border-radius: 14%;
		background: linear-gradient(140deg, #3a2a63, #2a2148);
		color: #c9b8f0;
		font-family: var(--font-show);
		font-size: calc(var(--cell) * 0.36);
		transition: transform 0.15s;
	}
	button:enabled {
		cursor: pointer;
	}
	button:enabled:hover {
		transform: translateY(-4%);
		border-color: #c98bff;
	}
	button:focus-visible {
		outline: 3px solid #fcd34d;
		outline-offset: 2px;
	}
	.up {
		border-color: var(--c);
		background: color-mix(in srgb, var(--c) 24%, #171426);
		animation: turn 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.open {
		border-color: #fcd34d;
		background: #ece9f7;
	}
	/* Zurückgedreht: dieselbe Bewegung, einfach verdeckt. */
	button:not(.up) {
		animation: back 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.miss {
		border-color: #fb7185;
		animation: shake 0.5s ease-in-out;
	}
	.owned {
		animation: pair 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.up :global(svg),
	img {
		width: 74%;
		height: 74%;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	@keyframes turn {
		from {
			transform: perspective(40rem) rotateY(-180deg);
		}
	}
	@keyframes back {
		from {
			transform: perspective(40rem) rotateY(180deg);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-6%) rotate(-3deg);
		}
		40%,
		80% {
			transform: translateX(6%) rotate(3deg);
		}
	}
	@keyframes pair {
		40% {
			transform: scale(1.18) rotate(4deg);
		}
	}
</style>
