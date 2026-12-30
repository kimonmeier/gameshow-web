<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Chip from '../../shared/Chip.svelte';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import { MAX_WORDS, stakes } from '../stakes';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const mine = $derived(!!game.myTeam && game.myTeam.id === view.redactors);
	const rivals = $derived(game.teams.find((team) => team.id !== view.redactors)?.id);
	const color = (id?: string | null) => game.teams.find((team) => team.id === id)?.color;
	const points = (count: number) => (count === 1 ? '1 Punkt' : `${count} Punkte`);
	const title = $derived.by(() => {
		if (view.step === 'waiting') return 'Gleich kommt die erste Frage';
		if (view.step === 'redact')
			return mine ? 'Schwärzt ein bis drei Wörter' : `${game.label(view.redactors)} schwärzt gerade`;
		if (view.step === 'ready') return 'Fertig geschwärzt';
		return `Runde ${view.number} von ${view.rounds}: Beantworte die Frage`;
	});
	const chosen = $derived(view.secret?.marked.length ?? 0);
</script>

<Frame {title}>
	{#if view.secret && (view.step === 'redact' || view.step === 'ready')}
		{const locked = $derived(view.step !== 'redact' || !mine || game.paused)}
		<div class="paper words">
			{#each view.secret.words as word, at (at)}
				{const on = $derived(view.secret.marked.includes(at))}
				<button
					type="button"
					class={[on && 'on']}
					disabled={locked || (!on && chosen >= MAX_WORDS)}
					aria-pressed={on}
					onclick={() => ctx.send('MARK', at)}>{word}</button
				>
			{/each}
		</div>
		<div class="answer">Antwort: <b>{view.secret.answer}</b></div>
		{#if chosen}
			<div class="stakes">
				{#key chosen}
					<Chip color={color(rivals)}>Gelöst: {points(stakes(chosen).right)}</Chip>
					<Chip color={color(view.redactors)}>Nicht gelöst: {points(stakes(chosen).wrong)}</Chip>
				{/key}
			</div>
		{/if}
	{:else if view.step === 'redact' || view.step === 'ready'}
		<!-- Immer dasselbe Blatt, damit niemand die Länge der Frage sieht. -->
		<div class={['paper', 'blank', view.step === 'redact' && 'busy']}>
			{#each [30, 18, 24, 12, 26, 20, 28] as width, at (at)}
				<i style="--w: {width}; --at: {at}"></i>
			{/each}
		</div>
	{:else if view.words.length}
		<div class="paper words">
			{#each view.words as { text, tail }, at (`${view.number}-${at}`)}
				<span style="--at: {at}">
					{#if text === null}<i class="bar"></i>{:else}<b
							class={[view.uncovered.includes(at) && 'back']}>{text}</b
						>{/if}{tail}
				</span>
			{/each}
		</div>
		{#if view.answer}
			<div class="solution">{view.answer}</div>
		{:else if view.count && !view.result}
			<div class="stakes">
				<Chip color={color(rivals)}>Gelöst: {points(stakes(view.count).right)}</Chip>
				<Chip color={color(view.redactors)}>Nicht gelöst: {points(stakes(view.count).wrong)}</Chip>
			</div>
		{/if}
	{/if}

	{#snippet footer()}
		<div>
			{#if view.step === 'redact' && mine}
				<button
					type="button"
					class="done"
					disabled={!chosen || game.paused}
					onclick={() => ctx.send('DONE')}>Fertig</button
				>
			{:else if view.result}
				<b class={['result', view.verdict ? 'good' : 'bad']}>
					{view.verdict ? 'Richtig!' : 'Falsch!'}
				</b>
				<Chip color={color(view.winner)}>{points(view.gain)} für {game.label(view.winner)}</Chip>
			{:else if view.step === 'ask' || view.step === 'judged'}
				<Chip drums={view.drums} color={view.late ? undefined : color(rivals)}>
					{view.late ? 'Die Zeit ist um' : `${game.label(rivals)} antwortet`}
				</Chip>
			{/if}
		</div>
	{/snippet}
</Frame>

<style>
	.paper {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		width: calc(var(--u) * 82);
		padding: calc(var(--u) * 3) calc(var(--u) * 4);
		border-radius: calc(var(--u) * 1.2);
		background: #f6f1e4;
		color: #1b1826;
		box-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 3) #0008;
		animation: slide 0.55s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.words {
		gap: calc(var(--u) * 0.9) calc(var(--u) * 0.7);
		font-size: calc(var(--u) * 3.8);
		font-weight: 650;
		line-height: 1.3;
	}
	.words button {
		padding: 0 0.22em;
		border: 0;
		border-radius: 0.15em;
		background: #e5dcc4;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition:
			background 0.18s,
			color 0.18s,
			transform 0.18s;
	}
	.words button:hover:not(:disabled) {
		transform: translateY(-0.08em);
		background: #d6c9a6;
	}
	.words button:disabled {
		cursor: default;
	}
	.words button.on {
		background: #14101f;
		color: #a99fce;
		animation: strike 0.25s ease-out;
	}
	.words span {
		display: inline-flex;
		align-items: baseline;
		animation: appear 0.35s calc(var(--at) * 45ms) cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	.words b {
		font-weight: inherit;
	}
	/* Alle Balken sind gleich lang, sonst verriete die Länge das Wort. */
	.bar {
		align-self: center;
		width: calc(var(--u) * 13);
		height: calc(var(--u) * 3.9);
		border-radius: calc(var(--u) * 0.3);
		background: #14101f;
		transform-origin: left;
		animation: strike 0.45s calc(0.4s + var(--at) * 45ms) ease-out backwards;
	}
	.back {
		padding: 0 0.15em;
		border-radius: 0.15em;
		background: #fcd34d;
		animation: uncover 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.blank {
		gap: calc(var(--u) * 1.6);
		width: calc(var(--u) * 64);
	}
	.blank i {
		width: calc(var(--u) * var(--w) * 0.62);
		height: calc(var(--u) * 2.4);
		border-radius: calc(var(--u) * 0.3);
		background: #14101f;
		transform-origin: left;
	}
	.busy i {
		animation: scribble 3.5s calc(var(--at) * 0.35s) ease-in-out infinite both;
	}
	.answer b {
		color: #34d399;
	}
	.solution {
		color: #34d399;
		font: 400 calc(var(--u) * 5.4) / 1.1 var(--font-show);
		animation: pop 0.5s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.result {
		font: 400 calc(var(--u) * 3.6) / 1 var(--font-show);
		vertical-align: middle;
	}
	.good {
		color: #34d399;
	}
	.bad {
		color: #fb7185;
	}
	.done {
		padding: 0.35em 1.8em;
		border: 0;
		border-radius: 2em;
		background: #a855f7;
		color: #fff;
		font: 700 calc(var(--u) * 2.6) var(--font-ui);
		cursor: pointer;
		transition: transform 0.15s;
	}
	.done:hover:not(:disabled) {
		transform: scale(1.06);
	}
	.done:disabled {
		opacity: 0.35;
		cursor: default;
	}
	@keyframes slide {
		from {
			opacity: 0;
			transform: translateY(2em) rotate(-2deg);
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(0.4em);
		}
	}
	@keyframes strike {
		from {
			transform: scaleX(0.05);
		}
	}
	@keyframes uncover {
		from {
			background: #14101f;
			color: #14101f;
			transform: scale(1.25);
		}
	}
	@keyframes scribble {
		0% {
			transform: scaleX(0);
		}
		25%,
		80% {
			transform: none;
			opacity: 1;
		}
		100% {
			opacity: 0;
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
