<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import GameHost from './GameHost.svelte';
	import NextGame from './NextGame.svelte';

	/** Der grosse Bereich über den Teams, je nach Abschnitt der Show. */
	let { view, title }: { view: ShowView; title: boolean } = $props();
	const winner = $derived(view.teams.find((team) => team.id === view.result?.winner));
	const leading = $derived([...view.teams].sort((a, b) => b.showPoints - a.showPoints));
</script>

{#if view.phase === 'game'}
	<GameHost {view} />
{:else if view.phase === 'rules' && view.game}
	{#if title}
		<NextGame name={view.game.name} number={view.gameNumber} />
	{:else}
		<div class="center text">
			<p>Spiel {view.gameNumber}</p>
			<h1>{view.game.name}</h1>
		</div>
	{/if}
{:else if view.phase === 'result'}
	<div class="center">
		{#if winner}
			<p>Das Spiel gewinnt</p>
			<h1 class="huge" style="color: {winner.color}">{labelOf(view, winner.id)}</h1>
			<p class="points">
				+{view.result!.points}
				{view.result!.points === 1 ? 'Punkt' : 'Punkte'}
			</p>
		{:else}
			<h1 class="huge">Unentschieden</h1>
			<p>Niemand bekommt Punkte.</p>
		{/if}
	</div>
{:else if view.phase === 'winner'}
	<div class="center">
		<p>Die Show gewinnt</p>
		<h1 class="huge glow" style="color: {leading[0].color}">{labelOf(view, leading[0].id)}</h1>
		<p class="points">{leading[0].showPoints} zu {leading[1].showPoints}</p>
	</div>
{:else if view.phase === 'scores'}
	<div class="center">
		<p>So steht es, gespielt wird bis {view.targetPoints}</p>
		<div class="scores">
			{#each view.teams as team (team.id)}
				<div style="--c: {team.color}">
					<b>{team.showPoints}</b>
					<span>{labelOf(view, team.id)}</span>
					<i style="width: {Math.min(team.showPoints / view.targetPoints, 1) * 100}%"></i>
				</div>
			{/each}
		</div>
	</div>
{:else}
	<div class="center">
		<h1>{view.started ? 'Gleich geht es weiter' : 'Gleich geht es los'}</h1>
		{#if view.role === 'stage' && view.twitch}
			<iframe
				title="Twitch-Chat"
				src="https://www.giambaj.it/twitch/jchat/v2/?channel={encodeURIComponent(
					view.twitch,
				)}&animate=true&hide_commands=true&size=1&font=1&shadow=1"
			></iframe>
		{/if}
	</div>
{/if}

<style>
	h1 {
		font: 400 clamp(2rem, 7vh, 4.5rem) / 1.1 var(--font-show);
		text-wrap: balance;
	}
	.center {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 1rem;
		height: 100%;
		font-size: 1.6rem;
		text-align: center;
	}
	.huge {
		font-size: clamp(3rem, 15vh, 9rem);
		animation: land 0.6s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.glow {
		text-shadow: 0 0 60px currentColor;
	}
	.points {
		color: var(--gold);
		font: 400 2.6rem var(--font-show);
	}
	.text {
		gap: 0.4rem;
		animation: rise 0.6s cubic-bezier(0.2, 1, 0.3, 1);
	}
	.text p {
		color: var(--gold);
		font: 400 1.5rem/1.2 var(--font-show);
	}
	.text h1 {
		font-size: clamp(1.8rem, 6vh, 3.6rem);
	}
	/* Neben der Kamera, die immer in der Mitte bleibt. */
	iframe {
		position: absolute;
		top: 1.2rem;
		right: 1.2rem;
		width: calc(50vw - var(--gm) * 8 / 9 - 2.4rem);
		height: var(--gm);
		border: 0;
		border-radius: 1rem;
		background: #17142699;
	}
	.scores {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4rem;
		margin-top: 1rem;
	}
	.scores div {
		display: grid;
		justify-items: center;
		min-width: 18rem;
	}
	.scores b {
		color: var(--c);
		font: 400 clamp(5rem, 22vh, 13rem) / 1 var(--font-show);
	}
	.scores i {
		justify-self: start;
		height: 0.6rem;
		margin-top: 0.8rem;
		border-radius: 1rem;
		background: var(--c);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(1.5rem);
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(1.5);
		}
	}
</style>
