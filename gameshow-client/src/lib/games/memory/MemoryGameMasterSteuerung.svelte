<script lang="ts">
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import App from '$lib/services/GameManager';
	import { currentGamePhase, matchedCards, memorySlots, roundsRemaining } from './stores';
	import { MemoryPhase } from 'gameshow-lib/games/memory/MemoryPhase';
	import Icon from '@iconify/svelte';

	function nextRound() {
		App.getInstance().requireSocket().emit('PLAY_NEXT_ROUND');
	}

	/** Pairs found out of the total on the board. */
	$: totalPairs = Math.floor($memorySlots.length / 2);
	$: foundPairs = Math.floor($matchedCards.length / 2);
	$: boardCleared = totalPairs > 0 && foundPairs >= totalPairs;

	$: phaseLabel =
		$currentGamePhase === undefined
			? 'Bereit'
			: $currentGamePhase === MemoryPhase.PAUSE
				? 'Pause'
				: 'Läuft';
</script>

<GroupBox title="Steuerung" subtitle="Runden weiterschalten">
	<div slot="actions">
		<div
			class="badge gap-1.5 py-3 font-medium {boardCleared
				? 'badge-success'
				: 'badge-ghost border-base-content/15'}"
		>
			<Icon icon="mdi:cards-outline" width="13" />
			{boardCleared ? 'Feld leer' : phaseLabel}
		</div>
	</div>

	<div class="mb-3 grid grid-cols-2 gap-2">
		<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3 text-center">
			<div class="readout text-2xl">{foundPairs} / {totalPairs}</div>
			<div class="text-xs uppercase tracking-wider text-base-content/45">Paare</div>
		</div>
		<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3 text-center">
			<div class="readout text-2xl">{$roundsRemaining}</div>
			<div class="text-xs uppercase tracking-wider text-base-content/45">Runden übrig</div>
		</div>
	</div>

	{#if boardCleared && $roundsRemaining > 0}
		<div class="alert alert-info mb-3 py-2 text-sm">
			<Icon icon="mdi:information-outline" width="18" />
			Feld ist leer – starte die nächste Runde.
		</div>
	{/if}

	<button
		class="btn gap-2 normal-case {boardCleared ? 'btn-primary shadow-glow' : 'btn-outline'}"
		on:click={nextRound}
	>
		<Icon icon="mdi:skip-next-outline" width="20" />
		Nächste Runde
	</button>
</GroupBox>
