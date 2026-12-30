<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import { LAST } from '../levels';
	import type { View } from '../server';
	import Picture from './Picture.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);

	// Ein leises Ticken, das mit der Schärfe höher wird.
	const level = $derived(view.level);
	const running = $derived(view.step === 'open' && !game.paused);
	let audio: AudioContext | undefined;
	$effect(() => {
		if (!running || !level) return;
		audio ??= new AudioContext();
		const now = audio.currentTime;
		const tone = new OscillatorNode(audio, { type: 'triangle', frequency: 300 + (level / LAST) * 700 });
		const gain = new GainNode(audio, { gain: ctx.volume * 0.16 });
		gain.gain.setTargetAtTime(0, now + 0.01, 0.03);
		tone.connect(gain).connect(audio.destination);
		tone.start(now);
		tone.stop(now + 0.2);
	});
	$effect(() => () => void audio?.close());
</script>

<Frame title={view.question ?? 'Gleich braucht ihr gute Augen'}>
	<div class="picture">
		{#if view.url}
			{#key view.number}
				<Picture
					src={ctx.url(view.url)}
					level={view.level}
					stepMs={view.stepMs}
					sharp={view.sharp}
				/>
			{/key}
		{/if}
		{#if view.answer}<b>{view.answer}</b>{/if}
	</div>
	{#snippet footer()}<Outcome {game} none="Niemand hat es erkannt" />{/snippet}
</Frame>

<style>
	.picture {
		position: relative;
		display: grid;
		justify-items: center;
	}
	b {
		position: absolute;
		bottom: calc(var(--u) * -1.4);
		padding: 0.12em 0.9em;
		border-radius: 0.5em;
		background: #34d399;
		color: #022c22;
		font: 400 calc(var(--u) * 4.4) / 1.25 var(--font-show);
		white-space: nowrap;
		animation: pop 0.6s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.5);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		b {
			animation: none;
		}
	}
</style>
