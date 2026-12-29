<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const mine = $derived(!!ctx.me && game.turn === ctx.me && view.open && !game.paused);
	const year = (value: number) => (value < 0 ? `${-value} v. Chr.` : value);
	const hover = (gap: number | null) => mine && ctx.send('HOVER', gap);
</script>

<div class="wrap">
	<div class="next">
		{#if view.card && !view.placed}
			<div class="card new" style="--c: {game.color(game.turn)}">
				<span>?</span>
				<b>{view.card.title}</b>
			</div>
			<p>{game.name(game.turn)} legt</p>
		{:else if view.placed && !view.revealed}
			<h1>{view.placed.late ? 'Die Zeit ist um' : 'Stimmt das?'}</h1>
		{:else if view.placed}
			<h1 class="verdict" style="color: {view.placed.correct ? '#34d399' : '#fb7185'}">
				{view.placed.correct ? 'Richtig!' : `Falsch, Punkt für ${game.label(view.winner)}`}
			</h1>
		{:else}
			<h1>Was war zuerst?</h1>
		{/if}
	</div>

	<div class="row" style="--n: {view.row.length + 1}">
		{#each { length: view.row.length + 1 } as _, gap (gap)}
			{#if view.card}
				{#if view.placed?.gap === gap}
					{#key view.revealed}
						<div
							class={['card placed', view.revealed && (view.placed.correct ? 'right' : 'wrong')]}
							style="--c: {game.color(view.placed.by)}"
						>
							<span>{view.card.year === null || !view.revealed ? '?' : year(view.card.year)}</span>
							<b>{view.card.title}</b>
						</div>
					{/key}
				{:else if view.open}
					<button
						type="button"
						class={['gap', view.hover === gap && 'hover']}
						disabled={!mine}
						aria-label="Lücke {gap + 1}"
						onpointerenter={() => hover(gap)}
						onpointerleave={() => hover(null)}
						onfocus={() => hover(gap)}
						onclick={() => ctx.send('PLACE', gap)}
					>
						<i>↓</i>
					</button>
				{/if}
			{/if}
			{#if view.row[gap]}
				<div class="card">
					<span>{year(view.row[gap].year)}</span>
					<b>{view.row[gap].title}</b>
				</div>
			{/if}
		{/each}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: 1fr 1fr;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	.next {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.8rem;
		font-size: 1.3rem;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.8rem, 9cqh, 4rem) / 1.1 var(--font-show);
	}
	p {
		margin: 0;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: safe center;
		/* Je länger die Reihe, desto schmaler alles, damit sie auf einen Blick passt. */
		--size: clamp(0.72rem, calc(100cqw / var(--n) * 0.1), 1rem);
		gap: calc(var(--size) * 0.5);
		overflow: auto hidden;
		padding: 0.5rem 0;
		border-top: 4px solid #6b5f96;
	}
	.card {
		display: grid;
		flex: 0 1 11rem;
		align-content: center;
		gap: 0.3rem;
		min-width: 4.8rem;
		min-height: min(9.5rem, 38cqh);
		padding: calc(var(--size) * 0.6);
		border: 2px solid #6b4fa8;
		border-radius: 0.9rem;
		background: #221d38;
	}
	.card span {
		font: 400 calc(var(--size) * 1.65) / 1 var(--font-show);
		color: #fcd34d;
	}
	.card b {
		font-size: var(--size);
		line-height: 1.25;
		overflow-wrap: anywhere;
		hyphens: auto;
	}
	.new {
		--size: 1rem;
		flex-basis: auto;
		width: 17rem;
		border: 4px solid var(--c);
	}
	.new b {
		font-size: 1.35rem;
	}
	.placed {
		border: 3px solid var(--c);
		animation: drop 0.45s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.right,
	.wrong {
		border-color: #34d399;
		animation: turn 0.6s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.wrong {
		border-color: #fb7185;
		animation:
			turn 0.6s cubic-bezier(0.2, 1.3, 0.4, 1),
			shake 0.45s ease-in-out 0.5s;
	}
	.verdict {
		animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	.new {
		animation: deal 0.5s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.gap {
		flex: 0 1 2.6rem;
		min-width: 1.4rem;
		height: min(9.5rem, 38cqh);
		padding: 0;
		border: 2px dashed #6b5f96;
		border-radius: 0.7rem;
		background: none;
		color: #b9aee0;
		font-size: 1.5rem;
		transition: flex-basis 0.15s;
	}
	.gap i {
		font-style: normal;
	}
	.gap:enabled {
		cursor: pointer;
	}
	.hover {
		flex: 0 0 4rem;
		border-color: #fcd34d;
		background: #fcd34d22;
		color: #fcd34d;
	}
	.gap:focus-visible {
		outline: 3px solid #fcd34d;
	}
	@keyframes turn {
		from {
			transform: perspective(40rem) rotateY(180deg);
		}
	}
	@keyframes shake {
		20%,
		60% {
			translate: -0.4rem 0;
		}
		40%,
		80% {
			translate: 0.4rem 0;
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@keyframes deal {
		from {
			opacity: 0;
			transform: translateY(-4rem) rotate(-7deg);
		}
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-3rem);
		}
	}
</style>
