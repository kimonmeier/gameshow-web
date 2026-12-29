<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { applyVolume, volume } from '../audio.svelte';
	import { nameOf } from '../people';
	import { act } from './act.svelte';

	let { view }: { view: ShowView } = $props();
	const SOUNDS = [
		['right', 'Richtig'],
		['wrong', 'Falsch'],
		['next', 'Nächstes Spiel'],
		['win', 'Sieg'],
	] as const;
	const SLIDERS = [
		['effects', 'Effekte'],
		['music', 'Musik'],
		['voices', 'Stimmen'],
	] as const;
</script>

<div class="flow">
	<section class="panel">
		<h2>Für alle abspielen</h2>
		<div class="row">
			{#each SOUNDS as [name, label] (name)}
				<button type="button" onclick={() => act({ do: 'sound', name })}>{label}</button>
			{/each}
			<button type="button" class="main" onclick={() => act({ do: 'music', on: !view.music })}>
				{view.music ? 'Musik ausblenden' : 'Musik starten'}
			</button>
		</div>
	</section>
	<section class="panel">
		<h2>Lautstärke auf diesem Gerät</h2>
		{#each SLIDERS as [key, label] (key)}
			<label class="slider">
				{label}
				<input
					type="range"
					min="0"
					max="1"
					step="0.05"
					bind:value={volume[key]}
					oninput={applyVolume}
				/>
			</label>
		{/each}
	</section>
	<section class="panel">
		<h2>Stimmen</h2>
		<label class="check">
			<input
				type="checkbox"
				checked={view.appAudio}
				onchange={(e) => act({ do: 'configure', appAudio: e.currentTarget.checked })}
			/>
			Alle hören sich über die App
		</label>
		<p class="muted">
			Nur so kann die App den Gegner in verdeckten Runden stumm schalten. Schliesst dafür Discord,
			sonst hört ihr euch doppelt.
		</p>
	</section>
	<section class="panel">
		<h2>Buzzer ausserhalb eines Spiels</h2>
		<div class="row">
			<button
				type="button"
				disabled={view.phase === 'game'}
				onclick={() => act({ do: 'buzzer', open: view.buzzer.state === 'closed' })}
			>
				{view.buzzer.state === 'closed' ? 'Buzzer freigeben' : 'Buzzer schliessen'}
			</button>
			{#if view.buzzer.by}<b>{nameOf(view, view.buzzer.by)} war zuerst</b>{/if}
		</div>
		{#if view.desk!.buzzes.length > 1}
			<p class="muted">
				{view
					.desk!.buzzes.slice(1)
					.map(
						({ player, behindMs }) => `${nameOf(view, player)} ${Math.round(behindMs)} ms später`,
					)
					.join(', ')}
			</p>
		{/if}
	</section>
</div>

<style>
	.flow {
		display: grid;
		gap: 1rem;
	}
	.slider {
		display: grid;
		grid-template-columns: 6rem 1fr;
		align-items: center;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
</style>
