<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Symbols from './Symbols.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const sets = $derived(
		(view.sets ?? []).map((set) => set.map((at) => at + 1).join(' · ')).join('  oder  '),
	);
	const verdict = $derived(
		view.right === null ? 'Aufgelöst, kein Punkt' : view.right ? 'Das ist ein Set' : 'Kein Set',
	);
</script>

<Desk
	title={{
		waiting: 'Bereit zum Austeilen',
		deal: 'Die Karten werden gelegt …',
		open: 'Alle suchen ein Set',
		buzzed: `${game.name(view.answering)} antwortet`,
		check: 'Stimmt es?',
		solved: verdict,
	}[view.step]}
	note={view.step === 'buzzed'
		? 'Tippe die drei genannten Karten an und löse dann auf.'
		: `Gespielt wird bis ${view.toWin}`}
>
	{#if view.step !== 'waiting'}
		<div class="cards">
			{#each view.cards as card, at (at)}
				<button
					type="button"
					class={[view.picked.includes(at) && 'picked']}
					aria-pressed={view.picked.includes(at)}
					disabled={!card ||
						view.step !== 'buzzed' ||
						(view.picked.length === 3 && !view.picked.includes(at))}
					onclick={() => ctx.send('PICK', at)}
				>
					<b>{at + 1}</b>
					{#if card}<Symbols {card} />{/if}
				</button>
			{/each}
		</div>
		<p>Nur du siehst das: <b>{sets}</b></p>
	{/if}
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			<Button kind="main" disabled={view.picked.length < 3} onclick={() => ctx.send('CHECK')}>
				Auflösen
			</Button>
			<Button kind="bad" onclick={() => ctx.send('NO_ANSWER')}>Keine Antwort</Button>
		{:else if view.step === 'open'}
			<Button disabled={view.hints.length === 2} onclick={() => ctx.send('HINT')}>Tipp geben</Button>
			<Button onclick={() => ctx.send('SKIP')}>Set zeigen</Button>
		{:else}
			<Button
				kind="main"
				disabled={view.step === 'deal' || view.step === 'check'}
				onclick={() => ctx.send('NEXT')}
			>
				{view.step === 'waiting'
					? 'Karten austeilen'
					: view.right === false
						? 'Weitersuchen'
						: 'Neue Karten'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5rem;
		max-width: 34rem;
	}
	button {
		position: relative;
		padding: 0.3rem;
		border: 3px solid transparent;
		border-radius: 0.6rem;
		background: #f4f1fb;
		aspect-ratio: 3 / 2;
		transition: transform 0.15s;
	}
	button:enabled {
		cursor: pointer;
	}
	button:enabled:hover {
		transform: translateY(-3px);
	}
	button:focus-visible {
		outline: 3px solid #fcd34d;
		outline-offset: 2px;
	}
	button b {
		position: absolute;
		top: 0.2rem;
		left: 0.4rem;
		color: #4a3f70;
		font: 400 1.2rem/1 var(--font-show);
	}
	.picked {
		border-color: #f0a800;
		box-shadow: 0 0 0 2px #fcd34d;
	}
	p {
		margin: 0.8rem 0 0;
		color: var(--muted);
	}
	p b {
		color: #fcd34d;
		white-space: pre-wrap;
	}
</style>
