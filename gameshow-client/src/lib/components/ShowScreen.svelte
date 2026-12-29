<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import GameHost from './GameHost.svelte';
	import GamemasterCamera from './GamemasterCamera.svelte';
	import NextGame from './NextGame.svelte';

	/** Der grosse Bereich über den Teams, je nach Abschnitt der Show. */
	let { view }: { view: ShowView } = $props();
	const winner = $derived(view.teams.find((team) => team.id === view.result?.winner));
	const leading = $derived([...view.teams].sort((a, b) => b.showPoints - a.showPoints));

	/** So lange wie der Ton «nächstes Spiel». Danach erscheinen die Regeln. */
	const TITLE_MS = 8_800;
	const phase = $derived(view.phase);
	let before: ShowView['phase'] | undefined;
	let title = $state(false);
	// Nur beim Wechsel zu den Regeln, nicht wenn sich jemand erst danach verbindet.
	$effect.pre(() => {
		const announce = phase === 'rules' && before !== undefined;
		before = phase;
		title = announce;
		if (!announce) return;
		const timer = setTimeout(() => (title = false), TITLE_MS);
		return () => clearTimeout(timer);
	});
</script>

{#if view.phase === 'game'}
	<GameHost {view} />
{:else if view.phase === 'rules' && view.game}
	<!-- Die Kamera bleibt dasselbe Element, sonst müsste ihr Bild zweimal neu laden. -->
	<div class={['rules', title && 'title']}>
		<div class="big"><GamemasterCamera {view} /></div>
		{#if title}
			<NextGame name={view.game.name} number={view.gameNumber} />
		{:else}
			<div class="text">
				<p>Spiel {view.gameNumber}</p>
				<h1>{view.game.name}</h1>
			</div>
		{/if}
	</div>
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
	<div class={['pause', view.role === 'stage' && view.twitch && 'chat']}>
		<div class="big"><GamemasterCamera {view} /></div>
		{#if view.role === 'stage' && view.twitch}
			<iframe
				title="Twitch-Chat"
				src="https://www.giambaj.it/twitch/jchat/v2/?channel={encodeURIComponent(
					view.twitch,
				)}&animate=true&hide_commands=true&size=1&font=1&shadow=1"
			></iframe>
		{/if}
		<h1>{view.started ? 'Gleich geht es weiter' : 'Gleich geht es los'}</h1>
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
	.rules {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		justify-items: center;
		gap: 1rem;
		height: 100%;
		text-align: center;
	}
	.rules.title {
		grid-template-rows: clamp(7rem, 20vh, 14rem) minmax(0, 1fr);
	}
	.rules .big {
		height: 100%;
		min-height: 0;
		max-width: 100%;
		aspect-ratio: 16 / 9;
	}
	.text p {
		color: var(--gold);
		font: 400 1.5rem/1.2 var(--font-show);
	}
	.text h1 {
		font-size: clamp(1.8rem, 6vh, 3.6rem);
	}
	.pause {
		display: grid;
		align-content: start;
		justify-content: center;
		justify-items: center;
		gap: 1.2rem;
		height: 100%;
		text-align: center;
	}
	.pause .big {
		aspect-ratio: 16 / 9;
		width: min(62vw, calc((78vh - 11rem) * 16 / 9));
	}
	.chat {
		grid-template-columns: auto minmax(16rem, 24rem);
	}
	.chat h1 {
		grid-column: 1 / -1;
	}
	iframe {
		width: 100%;
		height: 100%;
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
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(1.5);
		}
	}
</style>
