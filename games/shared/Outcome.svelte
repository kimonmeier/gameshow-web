<script lang="ts">
	import Buzzed from './Buzzed.svelte';
	import type { useGame } from './game.svelte';
	import type { QuizView } from './quiz';

	/** Zeile unter der Aufgabe: wer antwortet und wie es ausging. */
	let { game, none = 'Niemand hat es gewusst', points = 1 }: {
		game: ReturnType<typeof useGame<QuizView>>;
		none?: string;
		/** So viel gibt eine richtige Antwort. */
		points?: number;
	} = $props();
	const view = $derived(game.view);
</script>

<div class="line">
	{#if view.result}
		<b class={['result', view.right ? 'good' : 'bad']}>{view.right ? 'Richtig!' : 'Falsch!'}</b>
		{#if view.winner}
			<span class="point" style="--c: {game.team(view.winner)?.color}">
				{view.right && points > 1 ? `${points} Punkte` : 'Punkt'} für {game.label(view.winner)}
			</span>
		{/if}
	{:else if view.answering}
		{#key view.drums}
			<div class={[view.drums && 'tense']}>
				<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
			</div>
		{/key}
		{#if view.late && view.step === 'buzzed'}<span class="late">Zeit um</span>{/if}
	{:else if view.step === 'closed'}
		{#key view.drums}<span class={['late', view.drums && 'tense']}>Die Zeit ist um</span>{/key}
	{:else if view.step === 'solved'}
		<span class="late">{none}</span>
	{/if}
</div>

<style>
	.line {
		--buzzed: calc(var(--u, 0.65rem) * 2.6);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.8rem;
		height: calc(var(--u, 0.65rem) * 5.4);
		font-size: calc(var(--u, 0.65rem) * 2.4);
		white-space: nowrap;
	}
	.result {
		font: 400 1.5em/1.1 var(--font-show);
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.good {
		color: #34d399;
	}
	.bad {
		color: #fb7185;
	}
	.point {
		padding: 0.25em 1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
		font-weight: 700;
		animation: pop 0.5s 0.15s cubic-bezier(0.2, 1.7, 0.4, 1) backwards;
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
		.tense {
			animation: none;
		}
	}
</style>
