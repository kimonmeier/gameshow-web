<script lang="ts">
	import type { useGame } from './game.svelte';
	import type { RelayView } from './relay';

	/** Zeile unter dem Spielfeld: wer dran ist, wer raus ist und wer den Punkt bekommt. */
	let { game }: { game: ReturnType<typeof useGame<RelayView>> } = $props();
	const view = $derived(game.view);
</script>

<div class="line">
	{#if view.result}
		{#if view.winner}
			<span class="chip" style="--c: {game.team(view.winner)?.color}">
				Punkt für {game.label(view.winner)}
			</span>
		{:else}
			<span class="good">Alles gefunden! Niemand bekommt einen Punkt</span>
		{/if}
	{:else if view.step === 'topic'}
		<span class="chip" style="--c: {game.team(view.starter)?.color}">
			{game.label(view.starter)} beginnt
		</span>
	{:else if view.step === 'turn'}
		{#key game.turn}
			<span class="chip" style="--c: {game.color(game.turn)}">{game.name(game.turn)} ist dran</span>
		{/key}
		{#if view.late}<span class="late">Zeit um</span>{/if}
	{:else if view.step === 'failed' || view.step === 'complete'}
		{#key view.drums}
			<span class={['late', view.drums && 'tense']}>
				{view.step === 'failed' ? `${game.name(view.loser)} …` : 'Alles gefunden!'}
			</span>
		{/key}
	{/if}
</div>

<style>
	.line {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.8em;
		font-size: calc(var(--u, 0.65rem) * 2.6);
		font-weight: 700;
		white-space: nowrap;
	}
	.chip {
		padding: 0.25em 1.1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.good {
		color: #34d399;
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.late {
		color: #fcd34d;
		animation: pop 0.4s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	/* So lang wie der Trommelwirbel. */
	.tense {
		animation: tense 1.25s ease-in;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@keyframes tense {
		0%,
		20%,
		40%,
		60%,
		80% {
			transform: translateX(-0.25rem) scale(1.02);
		}
		10%,
		30%,
		50%,
		70%,
		90% {
			transform: translateX(0.25rem) scale(1.05);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		span {
			animation: none !important;
		}
	}
</style>
