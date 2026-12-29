<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import type { Snippet } from 'svelte';
	import Countdown from './Countdown.svelte';
	import GamemasterCamera from './GamemasterCamera.svelte';
	import ShowScreen from './ShowScreen.svelte';
	import TeamBox from './TeamBox.svelte';

	/**
	 * Aufteilung für Bühne und Spieler. Der Gamemaster sitzt immer oben in der Mitte,
	 * nie zwischen den Teams. Regeln und Pause zeigen ihn an derselben Stelle gross.
	 */
	let { view, extra }: { view: ShowView; extra?: Snippet } = $props();
	const large = $derived(['rules', 'lobby', 'pause'].includes(view.phase));
	/** Eine Person füllt kein Feld für zwei, sonst bliebe von ihr nur ein Streifen. */
	const single = $derived(view.teams.every((team) => team.members.length < 2));
	const clock = $derived(!!view.countdown || view.paused);
</script>

<div
	class={['stage', single && 'single', large && 'large']}
	style="--a: {view.teams[0].color}; --b: {view.teams[1].color}"
>
	{#if !large}<div class="gm"><GamemasterCamera {view} /></div>{/if}
	<main><ShowScreen {view} /></main>
	{#if clock}<div class="clock"><Countdown {view} sound /></div>{/if}
	<footer>
		<div class="one"><TeamBox {view} team={view.teams[0]} /></div>
		<div class="extra">{@render extra?.()}</div>
		<div class="two"><TeamBox {view} team={view.teams[1]} right /></div>
	</footer>
</div>

<style>
	.stage {
		position: relative;
		display: grid;
		grid-template-rows: clamp(7rem, 20vh, 14rem) minmax(0, 1fr) clamp(8rem, 22vh, 16rem);
		gap: 0.8rem;
		height: 100vh;
		overflow: hidden;
		padding: 1.2rem;
		background:
			radial-gradient(
				ellipse 45% 80% at 0% 60%,
				color-mix(in oklab, var(--a) 28%, transparent),
				transparent
			),
			radial-gradient(
				ellipse 45% 80% at 100% 60%,
				color-mix(in oklab, var(--b) 24%, transparent),
				transparent
			),
			var(--bg);
	}
	main {
		min-height: 0;
	}
	.clock {
		position: absolute;
		top: 1.2rem;
		right: 1.4rem;
	}
	.large {
		grid-template-rows: minmax(0, 1fr) clamp(8rem, 22vh, 16rem);
	}
	.gm {
		justify-self: center;
		height: 100%;
		min-height: 0;
		aspect-ratio: 16 / 9;
	}
	footer {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		gap: 1.2rem;
		min-height: 0;
	}
	.one,
	.two {
		width: min(100%, 60vh);
		min-height: 0;
	}
	.two {
		justify-self: end;
	}
	.single :is(.one, .two) {
		width: min(100%, 38vh);
	}
	.extra {
		display: grid;
		place-items: center;
	}
</style>
