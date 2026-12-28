<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { GameScreenNextGameInfo } from '$lib/models/Game';

	export let info: GameScreenNextGameInfo;

	/** How long the name stays scrambled before it locks in. */
	const SCRAMBLE_MS = 2_800;
	const TICK_MS = 55;
	const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@%&*?';

	let display = '';
	let settled = false;
	let ticker: ReturnType<typeof setInterval> | undefined;

	/**
	 * Slot-machine reveal: every character keeps rolling until its own moment
	 * arrives, so the name is never legible up front and there is constant
	 * movement while the card is on screen.
	 */
	function startReveal(name: string) {
		clearTicker();
		settled = false;

		const started = Date.now();
		const chars = [...name];
		// Letters lock in left to right across the scramble window.
		const lockAt = chars.map((_, index) => ((index + 1) / chars.length) * SCRAMBLE_MS);

		ticker = setInterval(() => {
			const elapsed = Date.now() - started;

			display = chars
				.map((char, index) => {
					if (char === ' ') {
						return ' ';
					}
					if (elapsed >= lockAt[index]) {
						return char;
					}
					return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
				})
				.join('');

			if (elapsed >= SCRAMBLE_MS) {
				display = name;
				settled = true;
				clearTicker();
			}
		}, TICK_MS);
	}

	function clearTicker() {
		if (ticker) {
			clearInterval(ticker);
			ticker = undefined;
		}
	}

	// Restart whenever a different game is announced.
	$: startReveal(info.gameName);

	onDestroy(clearTicker);
</script>

<div class="next-game flex flex-col items-center gap-7 text-center">
	<!-- Game number drops in and keeps a slow pulse so nothing is ever still. -->
	<div
		class="badge-drop rounded-badge border border-primary/40 bg-primary/15 px-7 py-2.5 text-primary backdrop-blur-sm"
	>
		<span class="font-sans text-sm font-semibold uppercase tracking-[0.32em]">
			Spiel {info.gameNumber}
		</span>
	</div>

	<div class="relative">
		<!-- Sweeping light bar travels across the title while it scrambles. -->
		<div class="sweep pointer-events-none absolute inset-0 -z-10" class:sweep-done={settled} />

		<h1
			class="title bg-gradient-to-br from-primary via-secondary to-accent bg-clip-text text-6xl font-bold text-transparent sm:text-8xl"
			class:title-settled={settled}
			class:title-rolling={!settled}
		>
			{display}
		</h1>
	</div>

	<!-- Progress bar doubles as the countdown to the reveal. -->
	<div class="h-1 w-56 overflow-hidden rounded-full bg-base-content/10">
		<div class="reveal-bar h-full rounded-full bg-gradient-to-r from-primary to-accent" />
	</div>
</div>

<style>
	.badge-drop {
		animation: badge-in 3.1s cubic-bezier(0.22, 1.4, 0.4, 1) both,
			badge-breathe 5.1s ease-in-out 2.95s;
	}

	@keyframes badge-in {
		from {
			opacity: 0;
			transform: translateY(-2rem) scale(0.8);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	@keyframes badge-breathe {
		0% {
			transform: translateY(0) scale(1);
		}
		1% {
			transform: translateY(-0.1rem) scale(1);
		}
		6% {
			transform: translateY(-0.15rem) scale(1.42);
			filter: drop-shadow(0 0 70px oklch(var(--p) / 0.85));
		}
		15% {
			transform: translateY(-0.25rem) scale(0.79);
		}
		20% {
			transform: translateY(-0.3rem) scale(0.98);
		}
		30% {
			transform: translateY(-0.4rem) scale(1);
			filter: drop-shadow(0 0 45px oklch(var(--p) / 0.5));
		}
		55% {
			transform: translateY(-0.3rem) scale(1);
		}
		63% {
			transform: translateY(-0.25rem) scale(1.42);
			filter: drop-shadow(0 0 70px oklch(var(--p) / 0.85));
		}
		70% {
			transform: translateY(-0.15rem) scale(0.79);
		}
		78% {
			transform: translateY(-0.1rem) scale(0.98);
		}
		100% {
			transform: translateY(0) scale(1);
			filter: drop-shadow(0 0 45px oklch(var(--p) / 0.5));
		}
	}

	.title {
		/* Fixed tracking keeps the scramble from jittering the layout. */
		letter-spacing: 0.04em;
		font-variant-ligatures: none;
		animation: title-enter 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes title-enter {
		from {
			opacity: 0;
			transform: scale(0.86);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	/* While rolling: a constant shimmer plus a subtle shake. */
	.title-rolling {
		background-size: 220% 100%;
		animation: title-enter 0.6s cubic-bezier(0.22, 1, 0.36, 1) both,
			gradient-roll 1.1s linear infinite, title-jitter 0.14s steps(2, end) infinite;
	}

	@keyframes gradient-roll {
		to {
			background-position: 220% 0;
		}
	}

	@keyframes title-jitter {
		0%,
		100% {
			transform: translate3d(0, 0, 0);
		}
		50% {
			transform: translate3d(0, -1.5px, 0);
		}
	}

	/* On settle: a punch, then a slow float so the card never goes fully static. */
	.title-settled {
		animation: title-land 0.3s cubic-bezier(0.18, 1.5, 0.4, 1) both,
			title-float 5.1s ease-in-out 0.7s;
		filter: drop-shadow(0 0 45px oklch(var(--p) / 0.5));
	}

	@keyframes title-land {
		0% {
			transform: scale(1.22);
			filter: drop-shadow(0 0 70px oklch(var(--p) / 0.85));
		}
		60% {
			transform: scale(0.97);
		}
		100% {
			transform: scale(1);
		}
	}

	@keyframes title-float {
		0% {
			transform: translateY(0) scale(1);
		}
		1% {
			transform: translateY(-0.1rem) scale(1);
		}
		6% {
			transform: translateY(-0.15rem) scale(1.42);
			filter: drop-shadow(0 0 70px oklch(var(--p) / 0.85));
		}
		15% {
			transform: translateY(-0.25rem) scale(0.79);
		}
		20% {
			transform: translateY(-0.3rem) scale(0.98);
		}
		30% {
			transform: translateY(-0.4rem) scale(1);
			filter: drop-shadow(0 0 45px oklch(var(--p) / 0.5));
		}
		55% {
			transform: translateY(-0.3rem) scale(1);
		}
		63% {
			transform: translateY(-0.25rem) scale(1.42);
			filter: drop-shadow(0 0 70px oklch(var(--p) / 0.85));
		}
		70% {
			transform: translateY(-0.15rem) scale(0.79);
		}
		78% {
			transform: translateY(-0.1rem) scale(0.98);
		}
		100% {
			transform: translateY(0) scale(1);
			filter: drop-shadow(0 0 45px oklch(var(--p) / 0.5));
		}
	}

	.sweep {
		background: linear-gradient(
			100deg,
			transparent 35%,
			oklch(var(--a) / 0.35) 50%,
			transparent 65%
		);
		background-size: 250% 100%;
		animation: sweep-move 1.4s linear infinite;
		filter: blur(14px);
	}

	.sweep-done {
		animation: sweep-out 0.6s ease-out both;
	}

	@keyframes sweep-move {
		to {
			background-position: 250% 0;
		}
	}

	@keyframes sweep-out {
		to {
			opacity: 0;
		}
	}

	.reveal-bar {
		width: 0%;
		animation: reveal-fill 2.8s linear both;
	}

	@keyframes reveal-fill {
		to {
			width: 100%;
		}
	}

	/* Respect a reduced-motion preference: show the name, drop the movement. */
	@media (prefers-reduced-motion: reduce) {
		.badge-drop,
		.title,
		.title-rolling,
		.title-settled,
		.sweep,
		.reveal-bar {
			animation: none !important;
		}
	}
</style>
