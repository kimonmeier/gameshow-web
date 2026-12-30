<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Chip from '../../shared/Chip.svelte';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import { BETS, hits, WORDS } from '../bets';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const color = (id?: string | null) => game.teams.find((team) => team.id === id)?.color;
	const rivals = $derived(game.teams.find((team) => team.id !== view.reciters)?.id);
	const betting = $derived(view.step === 'bet' && !!game.myTeam && game.myTeam.id === rivals);
	const right = $derived(view.betShown && view.bet !== null && hits(view.bet, view.said));
	const words = $derived(view.said === 1 ? '1 Wort' : `${view.said} Wörter`);
</script>

<Frame title={view.title ?? 'Gleich kommt das erste Lied'}>
	{#if view.title}
		<p>
			{#key view.number}<strong>{view.given}</strong>{/key}
			{#each view.words as word, at (`${view.number}-${at}`)}
				{' '}<span
					class={[
						word === null ? 'gone' : at < view.said ? 'good' : 'rest',
						at === view.mistake && 'bad',
					]}
					style="--at: {at}">{word ?? '···'}</span
				>
			{/each}
		</p>
		<div class="track" style="--part: {view.said / WORDS}; --c: {color(view.reciters)}">
			{#each BETS as { from, to, points }, at (at)}
				<svelte:element
					this={betting ? 'button' : 'div'}
					role={betting ? 'button' : undefined}
					type={betting ? 'button' : undefined}
					class={['zone', view.bet === at && 'on', view.betShown && view.bet === at && (right ? 'hit' : 'miss')]}
					style="--from: {from}; flex-grow: {to - from + 1}; --bet: {color(rivals)}"
					onclick={betting && !game.paused ? () => ctx.send('BET', at) : undefined}
				>
					<b>{from} bis {to}</b>
					<small>{points} Punkte</small>
				</svelte:element>
			{/each}
			<i></i>
		</div>
	{/if}

	{#snippet footer()}
		<div>
			{#if view.step === 'bet'}
				<Chip color={color(rivals)}>
					{view.placed
						? betting
							? 'Eure Wette steht, ihr könnt sie noch ändern'
							: `${game.label(rivals)} hat gewettet`
						: betting
							? 'Klickt auf euren Tipp'
							: `${game.label(rivals)} wettet`}
				</Chip>
				{#if view.late}<Chip>Zeit um</Chip>{/if}
			{:else if view.step === 'recite'}
				<Chip color={color(view.reciters)}>{game.label(view.reciters)}: {words}</Chip>
				{#if view.late}<Chip>Zeit um</Chip>{/if}
			{:else if view.step === 'done'}
				{#if view.counted}
					<Chip color={color(view.reciters)}>
						{view.said === 1 ? '1 Punkt' : `${view.said} Punkte`} für {game.label(view.reciters)}
					</Chip>
				{:else}
					<Chip drums={view.drums}>{view.said === WORDS ? 'Alles richtig!' : `${words} richtig`}</Chip>
				{/if}
				{#if view.betShown && view.bet !== null}
					{#if right}
						<Chip color={color(rivals)}>{BETS[view.bet].points} Punkte für {game.label(rivals)}</Chip>
					{:else}
						<Chip>Wette verloren</Chip>
					{/if}
				{/if}
			{/if}
		</div>
	{/snippet}
</Frame>

<style>
	p {
		max-width: 27em;
		margin: 0;
		font-size: calc(var(--u) * 3.5);
		font-weight: 650;
		line-height: 1.6;
		text-wrap: balance;
	}
	strong {
		display: inline-block;
		color: #fcd34d;
		animation: hit 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	span {
		display: inline-block;
		padding: 0 0.14em;
		border-radius: 0.2em;
	}
	/* Alle Lücken sind gleich lang, sonst verriete die Länge das Wort. */
	.gone {
		min-width: 2.7em;
		line-height: 1.3;
		background: #2d2745;
		color: transparent;
		animation: appear 0.35s calc(var(--at) * 25ms) cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	.good {
		color: #34d399;
		animation: hit 0.35s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.rest {
		color: #b9b2d6;
		animation: flip 0.45s calc(var(--at) * 40ms) cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
	}
	.bad {
		background: #fb7185;
		color: #3f0713;
		animation: shake 0.5s;
	}
	.bad.gone {
		color: transparent;
	}
	.track {
		position: relative;
		display: flex;
		gap: calc(var(--u) * 0.6);
		width: calc(var(--u) * 84);
		padding-bottom: calc(var(--u) * 1.8);
	}
	.track::after,
	i {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: calc(var(--u) * 0.9);
		border-radius: 1em;
		background: #2d2745;
		content: '';
	}
	i {
		z-index: 1;
		background: var(--c);
		transform: scaleX(var(--part));
		transform-origin: left;
		transition: transform 0.45s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.zone {
		display: grid;
		flex: 1 1 0;
		align-content: center;
		height: calc(var(--u) * 8);
		padding: 0;
		border: calc(var(--u) * 0.3) solid #4a4168;
		border-radius: calc(var(--u) * 1.2);
		background: #1d1930;
		color: #ece9f7;
		font: 600 calc(var(--u) * 2) / 1.3 var(--font-ui);
		transition:
			border-color 0.2s,
			background 0.2s,
			transform 0.2s;
	}
	button.zone {
		cursor: pointer;
	}
	button.zone:hover {
		border-color: var(--bet);
		transform: translateY(-0.15em);
	}
	.zone b {
		font: 400 1.35em/1.2 var(--font-show);
	}
	.zone small {
		font-size: 0.8em;
		opacity: 0.8;
	}
	.on {
		border-color: var(--bet);
		background: var(--bet);
		color: #0f0d17;
		animation: hit 0.4s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.hit {
		box-shadow: 0 0 calc(var(--u) * 3) #34d399;
		border-color: #34d399;
	}
	.miss {
		border-color: #fb7185;
		filter: saturate(0.4);
		animation: shake 0.5s;
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(0.5em);
		}
	}
	@keyframes hit {
		from {
			transform: scale(1.25);
		}
	}
	@keyframes flip {
		from {
			transform: rotateX(90deg);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-0.2em);
		}
		40%,
		80% {
			transform: translateX(0.2em);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
