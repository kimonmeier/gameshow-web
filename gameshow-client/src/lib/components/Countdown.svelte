<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { play } from '../audio.svelte';
	import { session } from '../session.svelte';

	let { view, sound = false }: { view: ShowView; sound?: boolean } = $props();
	let now = $state(performance.now());

	$effect(() => {
		const timer = setInterval(() => (now = performance.now()), 100);
		return () => clearInterval(timer);
	});

	const left = $derived(
		view.countdown
			? Math.max(
					view.countdown.remainingMs - (view.paused ? 0 : Math.max(now - session.receivedAt, 0)),
					0,
				)
			: null,
	);
	const seconds = $derived(left === null ? null : Math.ceil(left / 1000));

	let previous: number | null = null;
	$effect(() => {
		if (sound && seconds !== null && previous !== null && seconds < previous && seconds <= 5) {
			play(seconds === 0 ? 'last' : 'tick');
		}
		previous = seconds;
	});
</script>

{#if view.paused}
	<div class="clock paused">Uhr angehalten</div>
{:else if seconds !== null && view.countdown}
	<div
		class={['clock', seconds <= 5 && 'soon']}
		role="timer"
		style="--part: {(left ?? 0) / view.countdown.totalMs}"
	>
		<b>{seconds}</b>
	</div>
{/if}

<style>
	.clock {
		display: grid;
		place-items: center;
		width: 4.4rem;
		height: 4.4rem;
		border-radius: 50%;
		background:
			radial-gradient(closest-side, #171426 80%, transparent 82%),
			conic-gradient(var(--gold) calc(var(--part) * 1turn), #3a3260 0);
	}
	b {
		color: var(--gold);
		font: 400 2rem/1 var(--font-show);
		font-variant-numeric: tabular-nums;
	}
	.soon {
		animation: beat 1s infinite;
	}
	.soon b {
		color: var(--bad);
	}
	.paused {
		width: auto;
		height: auto;
		padding: 0.5rem 1.2rem;
		border-radius: 2rem;
		background: var(--gold);
		color: #0f0d17;
		font-weight: 700;
	}
	@keyframes beat {
		0% {
			transform: scale(1.12);
		}
	}
</style>
