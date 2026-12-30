<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import TeamNotes from '../../shared/TeamNotes.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const plays = $derived(ctx.role === 'player' && !!ctx.me);
	const running = $derived(view.step === 'open' || view.step === 'buzzed');
</script>

<Frame title={view.category ? `Gesucht: ${view.category}` : 'Gleich suchen wir einen Begriff'}>
	{#if view.hints.length}
		<div class="hints">
			{#each view.hints as { label, text, owner, open }, at (`${view.number}-${at}`)}
				{const team = $derived(game.team(owner))}
				<div
					class={['hint', (owner || open) && 'given', at === view.at && 'now']}
					style="--c: {team?.color ?? '#fcd34d'}"
				>
					<span>{label}</span>
					{#if text}
						<b>{text}</b>
					{:else if owner}
						<em>bei {game.label(owner)}</em>
					{:else}
						<em>verdeckt</em>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	{#if view.term}
		<strong class="term">{view.term}</strong>
	{:else if running && view.question}
		{#key view.at}
			<div class="question">
				<p>{view.question}</p>
				{#if view.answer}<strong>{view.answer}</strong>{/if}
			</div>
		{/key}
	{/if}
	{#if running}
		{#if plays}
			<TeamNotes {ctx} {game} />
		{:else if game.teams.some(({ id }) => view.notes[id])}
			<div class="notes">
				{#each game.teams as { id, color } (id)}
					<p style="--c: {color}">{view.notes[id] ?? ''}</p>
				{/each}
			</div>
		{/if}
	{/if}

	{#snippet footer()}
		{#if view.step === 'open' && view.phase === 'answered'}
			<div class="told">
				{#if !view.by}
					Niemand weiss es, der Hinweis ist für alle
				{:else if view.told}
					<b class={[view.correct ? 'good' : 'bad']}>{view.correct ? 'Richtig!' : 'Falsch!'}</b>
					{const own = $derived(game.teamOf(view.by))}
					{const gets = $derived(view.correct ? own : game.teams.find(({ id }) => id !== own?.id))}
					<span style="--c: {gets?.color}">Hinweis für {game.label(gets?.id)}</span>
				{:else}
					{game.name(view.by)} hat geantwortet
				{/if}
			</div>
		{:else}
			<Outcome {game} none="Niemand hat den Begriff gefunden" />
		{/if}
	{/snippet}
</Frame>

<style>
	.hints {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5em;
		width: 100%;
	}
	.hint {
		display: grid;
		align-content: center;
		gap: 0.15em;
		height: calc(var(--u) * 9.4);
		padding: 0.2em 0.6em;
		border: calc(var(--u) * 0.25) solid #3b3358;
		border-radius: 0.6em;
		background: #17142699;
		transition:
			background 0.4s,
			border-color 0.4s;
	}
	.hint span {
		color: #b9b2d6;
		font-size: 0.8em;
	}
	.hint b {
		font-size: 1.05em;
		line-height: 1.15;
		text-wrap: balance;
		animation: flip 0.55s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	em {
		color: #8f86b5;
		font-size: 0.85em;
		font-style: normal;
	}
	.given {
		border-color: var(--c);
		background: color-mix(in srgb, var(--c) 22%, #171426);
	}
	.now:not(.given) {
		border-color: #fff;
		animation: wait 1.4s ease-in-out infinite;
	}
	.question {
		display: grid;
		gap: 0.2em;
		animation: rise 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.question p {
		margin: 0;
		color: #fcd34d;
		font-size: calc(var(--u) * 3.6);
		font-weight: 700;
		line-height: 1.2;
		text-wrap: balance;
	}
	strong {
		color: #34d399;
		font: 400 calc(var(--u) * 3.6) / 1.15 var(--font-show);
		animation: pop 0.5s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.term {
		font-size: calc(var(--u) * 7.5);
	}
	.notes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6em;
		width: 100%;
	}
	.notes p {
		min-height: 2.6em;
		margin: 0;
		padding: 0.4em 0.8em;
		border-left: calc(var(--u) * 0.5) solid var(--c);
		background: #17142699;
		font-size: calc(var(--u) * 1.7);
		text-align: left;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.told {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.8em;
		font-size: calc(var(--u) * 2.4);
		white-space: nowrap;
	}
	.told b {
		font: 400 1.5em/1.1 var(--font-show);
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.good {
		color: #34d399;
	}
	.bad {
		color: #fb7185;
	}
	.told span {
		padding: 0.25em 1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
		font-weight: 700;
	}
	@keyframes flip {
		from {
			opacity: 0;
			transform: perspective(30rem) rotateX(-90deg);
		}
	}
	@keyframes wait {
		50% {
			border-color: #ffffff44;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(1em);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
