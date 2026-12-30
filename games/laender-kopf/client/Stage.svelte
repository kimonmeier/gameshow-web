<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { linear, cubicInOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import { cut, lengthOf } from '../outline';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);

	const lengths = $derived(view.lines.map(lengthOf));
	const total = $derived(lengths.reduce((sum, length) => sum + length, 0));
	const drawn = new Tween(0);
	let round = -1;
	// Zwischen zwei Ständen vom Server zeichnet der Stift gleichmässig weiter.
	$effect(() => {
		const fresh = view.number !== round;
		round = view.number;
		if (fresh) void drawn.set(0, { duration: 0 });
		const rest = view.complete && view.step !== 'open';
		void drawn.set(total, rest ? { duration: 1200, easing: cubicInOut } : { duration: 280, easing: linear });
	});
	const visible = $derived(cut(view.lines, drawn.current));
	const pen = $derived(visible.at(-1)?.slice(-2));
	const finished = $derived(view.complete && drawn.current >= total - 1);
	const box = $derived(`-30 -30 ${view.width + 60} ${view.height + 60}`);
</script>

<Frame title={view.step === 'waiting' ? 'Gleich steht die Welt kopf' : 'Welches Land ist das?'}>
	{#key view.number}
		<svg viewBox={box} class={[view.turned && 'turned', finished && 'finished']} role="img" aria-label="Umriss">
			{#each visible as line, at (at)}
				<path d="M{line.join(' ')}" />
			{/each}
			{#if pen && !finished && view.step === 'open'}
				<circle class="glow" cx={pen[0]} cy={pen[1]} r="26" />
				<circle cx={pen[0]} cy={pen[1]} r="11" />
			{/if}
		</svg>
	{/key}
	{#if view.name}<b>{view.name}</b>{/if}
	{#snippet footer()}<Outcome {game} none="Niemand hat es erkannt" />{/snippet}
</Frame>

<style>
	svg {
		width: 100%;
		height: calc(var(--u) * 40);
		transition: transform 1.3s cubic-bezier(0.5, -0.2, 0.3, 1.25);
	}
	.turned {
		transform: rotate(180deg);
	}
	path {
		fill: #a78bfa00;
		stroke: #fcd34d;
		stroke-width: 9;
		stroke-linecap: round;
		stroke-linejoin: round;
		transition: fill 0.8s;
	}
	.finished path {
		fill: #a78bfa66;
	}
	circle {
		fill: #fff;
	}
	.glow {
		fill: #fcd34d66;
		animation: glow 0.8s ease-in-out infinite alternate;
	}
	b {
		position: absolute;
		padding: 0.2em 0.9em;
		border-radius: 0.5em;
		background: #0f0d17d9;
		color: #34d399;
		font: 400 calc(var(--u) * 6) / 1.2 var(--font-show);
		animation: pop 0.6s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	@keyframes glow {
		to {
			opacity: 0.3;
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.5);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.glow,
		b {
			animation: none;
		}
		svg {
			transition: none;
		}
	}
</style>
