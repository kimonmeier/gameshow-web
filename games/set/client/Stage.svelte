<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { backOut, cubicIn } from 'svelte/easing';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import { TRAITS, type Match } from '../cards';
	import type { View } from '../server';
	import Symbols from './Symbols.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const solved = $derived(view.step === 'solved');
	/** Während der Auflösung zählen nur die drei genannten Karten. */
	const focus = $derived(view.picked.length > 0 && (view.step === 'check' || solved));
	const WORDS: Record<Match, string> = {
		same: 'gleich',
		different: 'verschieden',
		mixed: 'zwei gleich',
	};
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Die Karte fliegt vom Stapel beim Gamemaster auf ihren Platz. */
	const deal = (node: Element) => {
		const box = node.getBoundingClientRect();
		const x = innerWidth / 2 - (box.left + box.width / 2);
		const y = -box.top - box.height;
		return {
			duration: calm ? 0 : 520,
			easing: backOut,
			css: (t: number, u: number) =>
				`z-index: 1; transform: translate(${x * u}px, ${y * u}px) rotate(${u * -28}deg) scale(${0.6 + 0.4 * t}); opacity: ${Math.min(1, t * 4)}`,
		};
	};
	/** Ein gefundenes Set fliegt zur Seite, die den Punkt bekommt. */
	const leave = (_: Element, side: number) => ({
		duration: calm ? 0 : 420,
		easing: cubicIn,
		css: (t: number, u: number) =>
			`z-index: 1; transform: translate(${side * u * 45}vw, ${u * 45}vh) rotate(${side * u * 50}deg) scale(${1 - 0.6 * u}); opacity: ${Math.min(1, t * 2)}`,
	});
	// Der Punkt ist beim Wegfliegen schon wieder leer, deshalb merkt sich das Bild die Seite.
	let side = $state(0);
	$effect(() => {
		if (solved) side = [-1, 1][game.teams.findIndex(({ id }) => id === view.winner)] ?? 0;
	});
</script>

<div class="wrap">
	<div class={['board', focus && 'focus']}>
		{#each view.cards as card, at (at)}
			<div class="slot">
				{#if card}
					{#key JSON.stringify(card)}
						<div class="fly" in:deal|global out:leave|global={side}>
							<div
								class={[
									'card',
									view.picked.includes(at) && 'picked',
									view.hints.includes(at) && 'hint',
									solved && view.picked.includes(at) && (view.right === false ? 'bad' : 'good'),
								]}
								style="--at: {view.picked.indexOf(at)}"
							>
								<b>{at + 1}</b>
								<Symbols {card} />
							</div>
						</div>
					{/key}
				{/if}
			</div>
		{/each}
	</div>

	<div class="line">
		{#if view.matches.length}
			{#each view.matches as match, at (at)}
				<span class={['chip', match]}>
					<i>{match === 'mixed' ? '✗' : '✓'}</i>
					{TRAITS[at].label}
					{WORDS[match]}
				</span>
			{/each}
		{:else if solved}
			<h1 class="pop">Keine Antwort</h1>
		{:else if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
			{#if view.step === 'buzzed'}<h1>Welche drei?</h1>{/if}
		{:else if view.step === 'open'}
			<h1 class="pop">{view.hints.length ? 'Ein Tipp vom Gamemaster' : 'Wo ist ein Set?'}</h1>
		{/if}
	</div>
</div>

<style>
	.wrap {
		container-type: inline-size;
		display: grid;
		grid-template: minmax(0, 1fr) 3.4rem / minmax(0, 1fr);
		gap: 0.5rem;
		/* Oben sitzt der Gamemaster, links und rechts die Kandidaten. Am Pult fehlt beides. */
		padding: calc(var(--gm, 0px) + 1.4rem) calc(var(--side, 0px) + 0.6rem) 0;
		width: 100%;
		height: 100%;
	}
	.board {
		container-type: size;
		display: grid;
		grid-template: repeat(3, minmax(0, 1fr)) / repeat(4, minmax(0, 1fr));
		gap: 0.7rem;
	}
	.slot {
		/* Alte und neue Karte liegen beim Wechsel kurz übereinander. */
		display: grid;
		min-width: 0;
		min-height: 0;
		border-radius: 0.9rem;
		background: #ffffff0a;
	}
	.fly {
		grid-area: 1 / 1;
		display: grid;
		min-width: 0;
		min-height: 0;
	}
	.card {
		position: relative;
		min-width: 0;
		min-height: 0;
		padding: 1.2cqh;
		border: 0.3rem solid transparent;
		border-radius: 0.9rem;
		background: linear-gradient(160deg, #fff, #ebe6f7);
		box-shadow: 0 0.25rem 0.6rem #0006;
		transition:
			transform 0.35s cubic-bezier(0.2, 1.6, 0.4, 1),
			border-color 0.2s,
			box-shadow 0.3s,
			opacity 0.35s;
	}
	b {
		position: absolute;
		top: 1cqh;
		left: 0.9cqw;
		color: #4a3f70;
		font: 400 7.5cqh/1 var(--font-show);
	}
	.picked {
		border-color: #fcd34d;
		box-shadow:
			0 0.8rem 1.4rem #0008,
			0 0 1.4rem #fcd34d99;
		transform: translateY(-3%) scale(1.04);
	}
	.focus .card:not(.picked) {
		opacity: 0.28;
	}
	.hint:not(.picked) {
		border-color: #fcd34d;
		animation: glow 1.4s ease-in-out infinite;
	}
	.good {
		border-color: #34d399;
		box-shadow: 0 0 1.8rem #34d399;
		animation: jump 0.7s calc(var(--at) * 0.1s) cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	.bad {
		border-color: #fb7185;
		box-shadow: 0 0 1.6rem #fb7185aa;
		animation: shake 0.5s ease-in-out;
	}

	.line {
		--buzzed: 1.6rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem 0.7rem;
		white-space: nowrap;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.4rem, 5.5cqh, 2.8rem) / 1.15 var(--font-show);
	}
	.chip {
		padding: 0.25em 0.9em;
		border-radius: 2em;
		background: #34d399;
		color: #022c22;
		font-size: clamp(0.5rem, 1.9cqi, 1.7rem);
		font-weight: 650;
		animation: pop 0.4s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.chip.mixed {
		background: #fb7185;
		color: #3f0713;
	}
	i {
		font-style: normal;
	}
	.pop {
		animation: pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@keyframes glow {
		50% {
			box-shadow: 0 0 1.8rem #fcd34d;
			transform: scale(1.03);
		}
	}
	@keyframes jump {
		35% {
			transform: translateY(-14%) scale(1.1) rotate(3deg);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-4%) rotate(-2deg);
		}
		40%,
		80% {
			transform: translateX(4%) rotate(2deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card,
		.chip,
		.pop {
			animation: none;
			transition: none;
		}
	}
</style>
