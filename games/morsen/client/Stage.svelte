<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import { CODE, beeps } from '../morse';
	import type { View } from '../server';
	import Signs from './Signs.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const plays = $derived(ctx.role === 'player' && !!ctx.me);
	const letters = Object.entries(CODE);

	let notes = $state('');
	$effect(() => {
		void view.number;
		notes = '';
	});

	// Nur diese Werte starten den Ton neu, nicht jeder neue Stand der Show.
	const id = $derived(view.signal?.id ?? 0);
	const silent = $derived(game.paused || !view.signal);
	let lit = $state(false);
	$effect(() => {
		if (silent || !id) return;
		const { signal, unitMs, pitch } = game.view;
		const audio = new AudioContext();
		const tone = new OscillatorNode(audio, { frequency: pitch });
		const gain = new GainNode(audio, { gain: 0 });
		tone.connect(gain).connect(audio.destination);
		tone.start();

		// Nach dem Ton für eine neue Runde ist kurz Ruhe.
		const start = audio.currentTime + 0.9;
		const timers: ReturnType<typeof setTimeout>[] = [];
		for (const { at, length } of beeps(signal!.codes, unitMs / 1000)) {
			// Weiche Kanten, sonst knackt es.
			gain.gain.setTargetAtTime(ctx.volume * 0.5, start + at, 0.004);
			gain.gain.setTargetAtTime(0, start + at + length, 0.004);
			const ms = (0.9 + at) * 1000;
			timers.push(setTimeout(() => (lit = true), ms), setTimeout(() => (lit = false), ms + length * 1000));
		}
		return () => {
			timers.forEach(clearTimeout);
			lit = false;
			void audio.close();
		};
	});
</script>

<Frame title={view.step === 'waiting' ? 'Gleich piept es' : 'Welches Wort hörst du?'}>
	<div class="alphabet">
		{#each letters as [letter, code] (letter)}<div><b>{letter}</b><Signs {code} /></div>{/each}
	</div>
	<div class="below">
		<div class={['lamp', lit && 'lit']} aria-hidden="true"></div>
		{#if view.codes || view.word}
			{#each view.codes ?? [...(view.word ?? '')] as _, at (at)}
				<div class="tile" style="--at: {at}">
					{#key view.word}
						<b class={[view.word && 'known']}>{view.word?.[at] ?? '?'}</b>
					{/key}
					{#if view.codes}<Signs code={view.codes[at]} />{/if}
				</div>
			{/each}
		{:else if plays}
			<label>
				Deine Mitschrift
				<input
					bind:value={notes}
					disabled={view.step !== 'open'}
					autocomplete="off"
					spellcheck="false"
					placeholder="Hier mitschreiben"
				/>
				<small>Esc verlässt das Feld, danach buzzert die Leertaste wieder.</small>
			</label>
		{/if}
	</div>
	{#snippet footer()}<Outcome {game} />{/snippet}
</Frame>

<style>
	.alphabet {
		display: grid;
		grid-template: repeat(6, auto) / repeat(5, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: 0.3em 0.5em;
		width: 100%;
		font-size: calc(var(--u) * 2.4);
	}
	.alphabet div {
		display: grid;
		grid-template-columns: 1.6em auto;
		align-items: center;
		justify-content: start;
		padding: 0.14em 0.6em;
		border-radius: 0.4em;
		background: #211c35;
	}
	b {
		font: 400 1.1em var(--font-show);
	}
	.alphabet b {
		color: #c4b5fd;
		text-align: left;
	}
	.below {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 0.9);
		width: 100%;
		height: calc(var(--u) * 11);
	}
	.lamp {
		flex: none;
		width: calc(var(--u) * 7);
		aspect-ratio: 1;
		margin-right: calc(var(--u) * 2);
		border: calc(var(--u) * 0.5) solid #3b3358;
		border-radius: 50%;
		background: #211c35;
		transition:
			background 0.12s,
			box-shadow 0.12s;
	}
	.lit {
		border-color: #fde68a;
		background: #fcd34d;
		box-shadow: 0 0 calc(var(--u) * 5) #fcd34d;
		transition: none;
	}
	label {
		display: grid;
		gap: 0.25em;
		width: 24em;
		font-size: calc(var(--u) * 1.8);
		font-weight: 650;
	}
	input {
		width: 100%;
		padding: 0.25em 0.6em;
		border: 3px solid #6b4fa8;
		border-radius: 0.4em;
		background: #171426;
		color: #fff;
		font: 400 calc(var(--u) * 3) var(--font-show);
		letter-spacing: 0.2em;
		text-transform: uppercase;
	}
	input::placeholder {
		color: #8f86b5;
		font: 400 0.6em var(--font-ui);
		letter-spacing: 0;
		text-transform: none;
	}
	input:focus {
		border-color: #fcd34d;
		outline: 0;
	}
	small {
		color: #b9b2d6;
		font-weight: 400;
	}
	.tile {
		display: grid;
		justify-items: center;
		align-content: start;
		gap: 0.6em;
		min-width: 5em;
		height: 6.2em;
		font-size: calc(var(--u) * 1.5);
		animation: rise 0.4s calc(var(--at) * 0.14s) cubic-bezier(0.2, 1.5, 0.4, 1) backwards;
	}
	.tile b {
		display: grid;
		place-items: center;
		width: 1.4em;
		height: 1.5em;
		border-radius: 0.2em;
		background: #2d2745;
		color: #8f86b5;
		font-size: 3em;
		line-height: 1;
	}
	.tile .known {
		background: #fcd34d;
		color: #1a1405;
		animation: turn 0.45s calc(var(--at) * 0.16s) cubic-bezier(0.2, 1.5, 0.4, 1) backwards;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(1rem);
		}
	}
	@keyframes turn {
		from {
			opacity: 0;
			transform: perspective(30rem) rotateY(-90deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tile,
		.tile .known {
			animation: none;
		}
	}
</style>
