<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const plays = $derived(ctx.role === 'player' && !!ctx.me && view.step === 'open');
	const locked = $derived(!!ctx.me && view.locked.includes(ctx.me));

	let text = $state('');
	let asked = 0;
	let mine: number | null = null;
	/** Abgeschickt, aber noch nicht vom Server bestätigt. */
	let sent: (number | null)[] = [];

	function guess(value: number | null) {
		sent.push(value === null ? null : Number(value.toFixed(view.decimals)));
		ctx.send('GUESS', value);
	}
	$effect(() => {
		const fresh = view.number !== asked;
		if (!fresh && view.mine === mine) return;
		const echo = sent.indexOf(view.mine);
		// Neue Frage, oder der Gamemaster hat die Schätzung korrigiert.
		if (fresh || echo < 0) text = view.mine === null ? '' : String(view.mine).replace('.', ',');
		sent = fresh ? [] : sent.slice(echo + 1);
		asked = view.number;
		mine = view.mine;
	});

	/** Versteht 1200, 1'200 und 57,1. */
	const parsed = $derived.by(() => {
		const clean = text.replace(/['’\s]/g, '').replace(',', '.');
		return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
	});

	function lock(event: Event) {
		event.preventDefault();
		if (parsed === null) return;
		guess(parsed);
		ctx.send('LOCK');
	}
	function paste(event: Event) {
		event.preventDefault();
		ctx.reportPaste();
	}

	const values = $derived([
		...view.guesses.map(({ value }) => value),
		...(view.step === 'solution' && view.answer !== null ? [view.answer] : []),
	]);
	const low = $derived(Math.min(...values));
	const span = $derived(Math.max(...values) - low || 1);
	/** Platz auf der Linie in Prozent, mit Rand. */
	const at = (value: number) => (values.length < 2 ? 50 : 8 + ((value - low) / span) * 84);
	/** Reihen, damit nahe Schätzungen sich nicht verdecken. */
	const rows = $derived.by(() => {
		const ends: number[] = [];
		return new Map(
			[...view.guesses]
				.sort((a, b) => a.value - b.value)
				.map(({ player, value }) => {
					const place = at(value);
					let row = ends.findIndex((end) => place - end > 15);
					if (row < 0) row = ends.length;
					ends[row] = place;
					return [player, row];
				}),
		);
	});
</script>

<div class="wrap">
	<h1>{view.question ?? 'Gleich kommt die erste Frage'}</h1>

	{#if view.guesses.length || view.step === 'solution'}
		<div class="line">
			{#each view.guesses as { player, value } (player)}
				<div
					class={['guess', view.step === 'solution' && view.nearest.includes(player) && 'best']}
					style="--c: {game.color(player)}; left: {at(value)}%; --row: {rows.get(player)}"
				>
					<span>{game.name(player)}</span>
					<b>{number(value, view.decimals)}</b>
				</div>
			{/each}
			{#if view.step === 'solution' && view.answer !== null}
				<div class="answer" style="left: {at(view.answer)}%">
					{number(view.answer, view.decimals)}
					{view.unit}
				</div>
			{/if}
			{#if !view.guesses.length}<p class="none">Niemand hat geschätzt</p>{/if}
		</div>
		<p class="info">
			{#if view.step === 'closed'}
				{view.guesses.length < view.locked.length ? '' : 'Und richtig ist …'}
			{:else if view.winners.length === 2}
				Gleich nah: Punkt für beide
			{:else if view.winners.length}
				Am nächsten! Punkt für {game.label(view.winners[0])}
			{/if}
		</p>
	{:else if view.step !== 'waiting'}
		<!-- Alle sehen dasselbe Feld, nur die Spieler können hineinschreiben. -->
		<form onsubmit={lock}>
			<div class="field">
				{#if plays}
					<!-- svelte-ignore a11y_autofocus -->
					<input
						bind:value={text}
						oninput={() => guess(parsed)}
						onpaste={paste}
						ondrop={paste}
						disabled={locked || game.paused}
						inputmode="decimal"
						autocomplete="off"
						autofocus
						aria-label="Deine Schätzung"
						placeholder="?"
					/>
				{:else}
					<div class="blank">?</div>
				{/if}
				<span>{view.unit}</span>
			</div>
			{#if plays && !locked}
				<button type="submit" disabled={parsed === null || game.paused}>Abgeben</button>
				{#if text && parsed === null}<p class="bad">Das ist keine Zahl.</p>{/if}
			{/if}
		</form>
		<div class="people">
			{#each game.people as person (person.id)}
				<span
					class={[view.locked.includes(person.id) && 'done']}
					style="--c: {game.color(person.id)}"
				>
					{person.name}
					{view.locked.includes(person.id)
						? 'hat abgegeben'
						: view.step === 'open'
							? 'überlegt …'
							: 'bis zum Schluss getippt'}
				</span>
			{/each}
		</div>
	{/if}
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		gap: 1rem;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.6rem, 7cqh, 3.8rem) / 1.15 var(--font-show);
		text-wrap: balance;
	}
	form {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 1.2rem;
	}
	.field {
		display: flex;
		align-items: baseline;
		gap: 1rem;
		font: 400 3rem var(--font-show);
	}
	input,
	.blank {
		width: 6em;
		padding: 0.15em 0.4em;
		border: 3px solid #6b4fa8;
		border-radius: 0.3em;
		background: #171426;
		color: #fff;
		font: inherit;
		text-align: right;
	}
	.blank {
		color: #8f86b5;
		text-align: center;
	}
	input:focus {
		border-color: #fcd34d;
		outline: 0;
	}
	button {
		padding: 0.7rem 2rem;
		border: 0;
		border-radius: 0.8rem;
		background: #34d399;
		color: #022c22;
		font: 700 1.2rem var(--font-ui);
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	p {
		margin: 0;
		font-size: 1.2rem;
	}
	.bad {
		color: #fb7185;
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		place-content: center;
		gap: 1rem;
		font-size: 1.4rem;
	}
	.people span {
		padding: 0.5rem 1.3rem;
		border: 2px solid var(--c);
		border-radius: 2rem;
	}
	.people .done {
		animation: done 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
		background: var(--c);
		color: #0f0d17;
		font-weight: 700;
	}
	.line {
		position: relative;
		align-self: center;
		height: 60%;
		border-bottom: 4px solid #6b5f96;
	}
	.guess {
		position: absolute;
		bottom: calc(1.6rem + var(--row) * 4.6rem);
		display: grid;
		padding: 0.3rem 1rem;
		transform: translateX(-50%);
		border: 3px solid var(--c);
		border-radius: 0.8rem;
		background: #171426;
		white-space: nowrap;
		transition:
			left 0.6s cubic-bezier(0.3, 1.2, 0.5, 1),
			bottom 0.4s,
			background 0.3s;
		animation: rise 0.5s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.guess::after {
		content: '';
		position: absolute;
		top: 100%;
		left: 50%;
		width: 3px;
		height: calc(1.6rem + var(--row) * 4.6rem);
		background: var(--c);
	}
	.guess b {
		font: 400 1.7rem/1.1 var(--font-show);
	}
	.best {
		animation: best 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);
		background: var(--c);
		color: #0f0d17;
	}
	.answer {
		position: absolute;
		top: calc(100% + 0.7rem);
		padding: 0.25rem 1.1rem;
		transform: translateX(-50%);
		border-radius: 0.8rem;
		background: #fcd34d;
		color: #0f0d17;
		font: 400 2rem var(--font-show);
		white-space: nowrap;
		animation: rise 0.6s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.info {
		min-height: 3.5rem;
		font-size: 1.5rem;
	}
	.none {
		position: absolute;
		inset: 40% 0 auto;
	}
	@keyframes best {
		40% {
			scale: 1.16;
		}
	}
	@keyframes done {
		40% {
			scale: 1.1;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 1.5rem;
		}
	}
</style>
