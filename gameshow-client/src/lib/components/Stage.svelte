<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import type { Snippet } from 'svelte';
	import Countdown from './Countdown.svelte';
	import { games } from '../games.svelte';
	import GamemasterCamera from './GamemasterCamera.svelte';
	import ShowScreen from './ShowScreen.svelte';
	import TeamBox from './TeamBox.svelte';
	import Verdict from './Verdict.svelte';

	/**
	 * Aufteilung für Bühne und Spieler. Der Gamemaster sitzt immer oben in der Mitte,
	 * nie zwischen den Teams. Regeln und Pause zeigen ihn an derselben Stelle gross.
	 */
	let { view, extra }: { view: ShowView; extra?: Snippet } = $props();
	const phase = $derived(view.phase);

	/** So lange wie der Ton «nächstes Spiel». Danach erscheinen die Regeln. */
	const TITLE_MS = 8_800;
	let before: ShowView['phase'] | undefined;
	let title = $state(false);
	// Nur beim Wechsel zu den Regeln, nicht wenn sich jemand erst danach verbindet.
	$effect.pre(() => {
		// Nach der Testrunde ist das Spiel schon bekannt.
		const announce = phase === 'rules' && before !== undefined && before !== 'game';
		before = phase;
		title = announce;
		if (!announce) return;
		const timer = setTimeout(() => (title = false), TITLE_MS);
		return () => clearTimeout(timer);
	});
	/** Wie gross der Gamemaster im Bild ist. */
	const size = $derived(
		phase === 'lobby' || phase === 'pause' ? 'huge' : phase === 'rules' && !title ? 'large' : '',
	);
	/** Eine Person füllt kein Feld für zwei, sonst bliebe von ihr nur ein Streifen. */
	const single = $derived(view.teams.every((team) => team.members.length < 2));
	/** Manche Spiele nutzen die Höhe bis unten, zwischen den Kandidaten hindurch. */
	const tall = $derived(view.phase === 'game' && !!games.ready[view.game?.hash ?? '']?.game.tall);
	const clock = $derived(!!view.countdown || view.paused);
</script>

<div
	class={['stage', single && 'single', size, tall && 'tall']}
	style="--a: {view.teams[0].color}; --b: {view.teams[1].color}"
>
	<!-- Immer dasselbe Element: Nur so lädt die Kamera beim Wechsel der Szene nicht neu. -->
	<div class="gm"><GamemasterCamera {view} /></div>
	<main><ShowScreen {view} {title} /></main>
	{#if view.game?.practice}<div class="practice"><b>Testrunde</b> zählt nicht</div>{/if}
	{#if clock}<div class="clock"><Countdown {view} sound /></div>{/if}
	<footer>
		<div class="one"><TeamBox {view} team={view.teams[0]} /></div>
		<div class="extra">{@render extra?.()}</div>
		<div class="two"><TeamBox {view} team={view.teams[1]} right /></div>
	</footer>
	<Verdict />
</div>

<style>
	.stage {
		position: relative;
		display: grid;
		--gm: clamp(7rem, 20vh, 14rem);
		/* Alle Kandidaten sind gleich gross, egal wie viel unter ihrer Kamera steht. */
		--cam: min(32vh, 19vw);
		/* Platz für Name und eine zweite Zeile mit Punkten. */
		--below: clamp(3.9rem, 9vh, 6rem);
		--corner: calc(var(--cam) * 9 / 16 + var(--below));
		grid-template-rows: var(--gm) minmax(0, 1fr) var(--corner);
		gap: 0.8rem;
		height: 100vh;
		overflow: hidden;
		padding: 1.2rem;
		transition: grid-template-rows 0.7s cubic-bezier(0.3, 1, 0.3, 1);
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
	.practice {
		position: absolute;
		z-index: 1;
		top: 1.2rem;
		left: 1.4rem;
		padding: 0.35rem 1rem;
		border-radius: 2rem;
		background: var(--gold);
		color: #1a1405;
		font-size: clamp(0.9rem, 2.2vh, 1.4rem);
		animation: practice 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes practice {
		from {
			opacity: 0;
			transform: translateX(-2rem) scale(0.8);
		}
	}
	/* Darunter bleibt Platz für «Spiel 1» und den Namen. */
	.large {
		--gm: min(100vh - var(--corner) - 13rem, 92vw * 9 / 16);
	}
	.huge {
		--gm: min(35vw, 78vh - 11rem);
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
		align-self: end;
	}
	.two {
		justify-self: end;
	}
	/* Das Spiel bekommt das ganze Fenster bis zum oberen Rand, Kameras und Uhr liegen darüber. */
	.tall {
		--gm: clamp(6rem, 17vh, 12rem);
		padding-top: 0;
		--side: max(10rem, 12vw);
		--cam: calc(var(--side) - 6px);
		/* Zwei Personen sitzen übereinander. */
		--corner: calc(var(--cam) * 9 / 8 + var(--below));
		grid-template-rows: var(--gm) minmax(0, 1fr) var(--corner);
	}
	.tall.single {
		--corner: calc(var(--cam) * 9 / 16 + var(--below));
	}
	.tall > * {
		grid-column: 1;
	}
	.tall > main {
		grid-row: 1 / 4;
	}
	.tall > .gm {
		z-index: 1;
		grid-row: 1;
		height: calc(100% - 0.8rem);
		margin-top: 0.8rem;
		/* Ein Klick auf die Kamera gilt dem Spiel dahinter. */
		pointer-events: none;
	}
	.tall > .clock {
		z-index: 1;
	}
	.tall > footer {
		z-index: 1;
		grid-row: 3;
		pointer-events: none;
	}
	.tall :is(.one, .two) {
		--stack: column;
		--across: 1;
		--label: 1.1rem;
	}
	.extra {
		display: grid;
		place-items: center;
	}
	/* Neben der linken Kamera, damit der Hinweis nie auf dem Spiel liegt. */
	.tall .extra {
		position: absolute;
		bottom: 1.2rem;
		left: calc(var(--side) + 1.6rem);
		font-size: 0.9rem;
	}
	.tall .two {
		grid-column: 3;
	}
</style>
