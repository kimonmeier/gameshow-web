<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { number, useGame } from '../../shared/game.svelte';
	import type { Draft, View } from '../server';
	import { OPS, SIGNS, format, type Op } from '../task';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const plays = $derived(ctx.role === 'player' && !!ctx.me && view.step === 'open');
	const writes = $derived(plays && !game.paused);

	const KEYS: Record<string, Op> = {
		'+': '+',
		'-': '-',
		'*': '*',
		x: '*',
		X: '*',
		'·': '*',
		'×': '*',
		'/': '/',
		':': '/',
		'÷': '/',
	};

	let mine = $state<Draft>([]);
	let at = $state(0);
	/** Hat gebuzzert, obwohl noch etwas fehlt. */
	let early = $state(false);
	let asked = 0;
	let known = '';
	/** Abgeschickt, aber noch nicht vom Server bestätigt. */
	let sent: string[] = [];
	$effect(() => {
		const next = JSON.stringify(view.mine);
		const fresh = view.number !== asked;
		if (!fresh && next === known) return;
		const echo = sent.indexOf(next);
		// Neue Rechnung, oder der Gamemaster hat etwas korrigiert.
		if (fresh || echo < 0) mine = [...view.mine];
		if (fresh) {
			at = 0;
			early = false;
		}
		sent = fresh ? [] : sent.slice(echo + 1);
		asked = view.number;
		known = next;
	});

	function put(place: number, op: Op | null) {
		mine[place] = op;
		early = false;
		const next = $state.snapshot(mine) as Draft;
		sent.push(JSON.stringify(next));
		ctx.send('FILL', next);
	}
	function type(op: Op) {
		put(at, op);
		// Weiter zur nächsten Lücke, sonst einfach ein Feld nach rechts.
		const gap = mine.findIndex((entry, i) => i > at && !entry);
		at = gap >= 0 ? gap : Math.min(at + 1, mine.length - 1);
	}
	function keydown(event: KeyboardEvent) {
		if (!writes || event.ctrlKey || event.metaKey || event.altKey) return;
		if (event.key === ' ') early = mine.includes(null);
		else if (KEYS[event.key]) type(KEYS[event.key]);
		else if (event.key === 'ArrowLeft') at = Math.max(at - 1, 0);
		else if (event.key === 'ArrowRight') at = Math.min(at + 1, mine.length - 1);
		else if (event.key === 'Delete') put(at, null);
		else if (event.key === 'Backspace') {
			if (!mine[at] && at > 0) at -= 1;
			put(at, null);
		} else return;
		event.preventDefault();
	}

	const ops = $derived<Draft>(view.answer ?? (plays ? mine : view.mine));
	const checked = $derived(view.step === 'solved' && !!view.answer);
	const result = $derived(
		view.result === null
			? 'geht nicht'
			: number(view.result, Number.isInteger(view.result) ? 0 : 2),
	);
	/** Breite in Schrifthöhen, damit auch vier Zahlen in eine Zeile passen. */
	const width = $derived.by(() => {
		if (!view.task) return 1;
		const { numbers, groups, target } = view.task;
		const digits = [...numbers, target].join('').length + (checked ? result.length : 1);
		return digits * 0.62 + groups.length * 0.8 + ops.length * 1.7 + numbers.length * 0.25 + 3;
	});
</script>

<svelte:window onkeydown={keydown} />

<div class="wrap">
	{#if view.task}
		{const { numbers, groups, target } = $derived(view.task)}
		<div class="sum" style="--w: {width}" role="group" aria-label="Rechnung">
			{#each numbers as value, i (i)}
				<span>
					{groups.some(([first]) => first === i) ? '(' : ''}{value}{groups.some(
						([, last]) => last === i,
					)
						? ')'
						: ''}
				</span>
				{#if i < ops.length}
					{const op = $derived(ops[i])}
					{#if writes}
						<button
							type="button"
							tabindex="-1"
							class={['box', i === at && 'cursor']}
							aria-label="Zeichen {i + 1}"
							onclick={() => (at = i)}
						>
							{op ? SIGNS[op] : ''}
						</button>
					{:else}
						<span
							class={['box', op && 'set', view.step === 'checking' && 'check']}
							style="--at: {i}">{op ? SIGNS[op] : ''}</span>
					{/if}
				{/if}
			{/each}
			<span>=</span>
			{#if checked}
				<span class={['box result', view.right ? 'right' : 'wrong']}>{result}</span>
			{:else if view.step === 'buzzed' || view.step === 'checking'}
				<span class={['box result', view.step === 'checking' && 'counting']}>?</span>
			{/if}
			<span class="target">{number(target)}</span>
		</div>
	{:else}
		<h1>Gleich kommt die erste Rechnung</h1>
	{/if}

	<div class="info">
		{#if view.step === 'open'}
			<p class="muted">Welche Zeichen fehlen? Punkt vor Strich!</p>
		{/if}
		{#if plays}
			<div class="signs">
				{#each OPS as op (op)}
					<button type="button" tabindex="-1" disabled={!writes} onclick={() => type(op)}>
						{SIGNS[op]}
					</button>
				{/each}
			</div>
			<p class={[early && 'early']}>
				{#if early}
					Es fehlen noch Zeichen.
				{:else if mine.includes(null)}
					Tipp die Zeichen mit der Tastatur ein.
				{:else}
					Fertig? Dann jetzt buzzern!
				{/if}
			</p>
		{:else if view.step === 'closed'}
			<p>Die Zeit ist um</p>
		{:else if view.answering && view.step !== 'solved'}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else if view.step === 'solved' && view.task}
			{#if !view.right && view.solution}
				<p>
					{view.answer ? 'Richtig wäre' : 'Niemand hat gebuzzert. Richtig wäre'}
					<b>{format(view.task, view.solution)}</b>
				</p>
			{/if}
			{#if view.winner}
				<p class="point" style="--c: {game.team(view.winner)?.color}">
					Punkt für {game.label(view.winner)}
				</p>
			{/if}
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: minmax(0, 1fr) minmax(9.5rem, auto);
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		align-self: center;
		margin: 0;
		font: 400 clamp(1.5rem, 8cqh, 3.4rem) / 1.15 var(--font-show);
	}
	.sum {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.22em;
		font: 400 min(32cqh, calc(98cqw / var(--w))) / 1 var(--font-show);
		white-space: nowrap;
	}
	/* Die Ziffern der Showschrift sitzen höher als die Mitte der Zeile. */
	.sum > span:not(.box) {
		translate: 0 0.12em;
	}
	.box {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		min-width: 1.2em;
		height: 1.3em;
		padding: 0 0.15em 0.1em;
		border: 0.05em solid #6b4fa8;
		border-radius: 0.2em;
		background: #3a2a63;
		color: #fff;
		/* Die Showschrift setzt Rechenzeichen zu hoch und zu klein. */
		font: 700 1em/1 var(--font-ui);
	}
	button.box {
		cursor: pointer;
	}
	.cursor {
		border-color: #fcd34d;
		box-shadow: 0 0 0.3em #fcd34d88;
	}
	.set {
		animation: pop 0.3s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	/* Beim Nachrechnen leuchten die Zeichen der Reihe nach auf. */
	.check {
		animation: check 0.5s ease-in-out calc(var(--at) * 0.22s) both;
	}
	.counting {
		animation: count 0.31s ease-in-out infinite alternate;
	}
	.result {
		padding: 0.22em 0.2em 0;
		background: #171426;
		font-family: var(--font-show);
		font-weight: 400;
	}
	.right,
	.wrong {
		animation: pop 0.4s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	.right {
		border-color: #34d399;
		background: #34d399;
		color: #022c22;
	}
	.wrong {
		border-color: #fb7185;
		background: #fb7185;
		color: #3f0713;
	}
	.target {
		color: #fcd34d;
	}
	.info {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.7rem;
	}
	p {
		margin: 0;
		font-size: 1.4rem;
	}
	p b {
		color: #fcd34d;
		white-space: nowrap;
	}
	.early {
		color: #fb7185;
	}
	.muted {
		color: var(--muted);
	}
	.point {
		padding: 0.3em 1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
		font-weight: 700;
	}
	.signs {
		display: flex;
		gap: 0.6rem;
	}
	.signs button {
		width: 3rem;
		height: 3rem;
		border: 0;
		border-radius: 0.7rem;
		background: #2d2745;
		color: #ece9f7;
		font: 700 1.6rem/1 var(--font-ui);
		cursor: pointer;
	}
	.signs button:hover:not(:disabled) {
		filter: brightness(1.2);
	}
	@keyframes check {
		50% {
			transform: translateY(-0.12em) scale(1.12);
			border-color: #fcd34d;
			box-shadow: 0 0 0.4em #fcd34daa;
		}
		to {
			border-color: #fcd34d;
		}
	}
	@keyframes count {
		to {
			transform: scale(1.12);
			border-color: #fcd34d;
		}
	}
	@keyframes pop {
		from {
			transform: scale(0.5);
			opacity: 0;
		}
	}
</style>
