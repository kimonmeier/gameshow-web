<script lang="ts">
	/** Titelkarte vor jedem Spiel: Der Name rollt durch und rastet Buchstabe für Buchstabe ein. */
	let { name, number }: { name: string; number: number } = $props();

	/** Passt zum Ton «nächstes Spiel»: Bei 2,8 Sekunden sitzt der Name. */
	const ROLL_MS = 2_800;
	const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@%&*?';
	let elapsed = $state(0);
	const settled = $derived(elapsed >= ROLL_MS);
	const shown = $derived(
		[...name]
			.map((char, at, all) =>
				char === ' ' || elapsed >= ((at + 1) / all.length) * ROLL_MS
					? char
					: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
			)
			.join(''),
	);

	$effect(() => {
		const started = Date.now();
		const timer = setInterval(() => {
			elapsed = Date.now() - started;
			if (elapsed >= ROLL_MS) clearInterval(timer);
		}, 55);
		return () => clearInterval(timer);
	});
</script>

<div class="card" style="--n: {Math.max(name.length, 8)}">
	<p>Spiel {number}</p>
	<div class="title">
		<div class={['sweep', settled && 'done']}></div>
		<h1 class={[settled ? 'settled' : 'rolling']} aria-label={name}>{shown}</h1>
	</div>
	<div class="bar"><i></i></div>
</div>

<style>
	.card {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 3.5vh;
		height: 100%;
	}
	p {
		padding: 0.5rem 1.8rem;
		border: 2px solid var(--violet);
		border-radius: 2rem;
		background: color-mix(in srgb, var(--violet) 18%, transparent);
		font: 400 clamp(1.2rem, 3.4vh, 2.2rem) / 1.2 var(--font-show);
		animation:
			drop 3.1s cubic-bezier(0.22, 1.4, 0.4, 1) both,
			beat 5.1s ease-in-out 2.95s;
	}
	.title {
		position: relative;
	}
	h1 {
		position: relative;
		padding: 0 0.1em;
		background: linear-gradient(110deg, var(--violet), #ec4899, var(--cyan), var(--violet));
		background-clip: text;
		background-size: 220% 100%;
		color: transparent;
		/* Auch der grösste Schlag der Animation bleibt im Bild. */
		font: 400 min(14vh, calc(95vw / var(--n))) / 1.2 var(--font-show);
		letter-spacing: 0.04em;
		white-space: pre;
	}
	.rolling {
		animation:
			enter 0.6s cubic-bezier(0.22, 1, 0.36, 1) both,
			shimmer 1.1s linear infinite,
			jitter 0.14s steps(2, end) infinite;
	}
	.settled {
		filter: drop-shadow(0 0 45px #a855f780);
		animation:
			land 0.3s cubic-bezier(0.18, 1.5, 0.4, 1) both,
			beat 5.1s ease-in-out 0.7s;
	}
	.sweep {
		position: absolute;
		inset: 0;
		background: linear-gradient(100deg, transparent 35%, #22d3ee59 50%, transparent 65%);
		background-size: 250% 100%;
		filter: blur(14px);
		animation: sweep 1.4s linear infinite;
	}
	.done {
		opacity: 0;
		transition: opacity 0.6s;
	}
	.bar {
		width: 16rem;
		height: 0.3rem;
		overflow: hidden;
		border-radius: 1rem;
		background: var(--panel-2);
	}
	i {
		display: block;
		height: 100%;
		background: linear-gradient(90deg, var(--violet), var(--cyan));
		transform-origin: left;
		animation: fill 2.8s linear both;
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-2rem) scale(0.8);
		}
	}
	@keyframes enter {
		from {
			opacity: 0;
			scale: 0.86;
		}
	}
	@keyframes shimmer {
		to {
			background-position: 220% 0;
		}
	}
	@keyframes jitter {
		50% {
			transform: translateY(-1.5px);
		}
	}
	@keyframes land {
		0% {
			transform: scale(1.22);
			filter: drop-shadow(0 0 70px #a855f7d9);
		}
		60% {
			transform: scale(0.97);
		}
	}
	/* Zwei Schläge im Takt des Tons. */
	@keyframes beat {
		0%,
		100% {
			transform: none;
		}
		6%,
		63% {
			transform: translateY(-0.2rem) scale(1.42);
			filter: drop-shadow(0 0 70px #a855f7d9);
		}
		15%,
		70% {
			transform: translateY(-0.2rem) scale(0.79);
		}
		20%,
		78% {
			transform: translateY(-0.2rem) scale(0.98);
		}
		1%,
		30%,
		55% {
			transform: translateY(-0.3rem);
		}
	}
	@keyframes sweep {
		to {
			background-position: 250% 0;
		}
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		p,
		h1,
		.sweep,
		i {
			animation: none;
		}
	}
</style>
