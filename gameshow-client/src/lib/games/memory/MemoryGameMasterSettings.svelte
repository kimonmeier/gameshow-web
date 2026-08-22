<script lang="ts">
	import FormField from '$components/formular/FormField.svelte';
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import { memoryAnzCol, memoryAnzRounds, memoryAnzRows } from './stores';

	$: totalCards = $memoryAnzCol * $memoryAnzRows;
	$: isOdd = totalCards > 0 && totalCards % 2 !== 0;
</script>

<GroupBox title="Einstellungen" subtitle="Spielfeld und Rundenanzahl">
	<div class="grid gap-3 sm:grid-cols-3">
		<FormField label="Spalten" stacked>
			<input
				bind:value={$memoryAnzCol}
				type="number"
				min="1"
				class="input input-bordered input-sm w-full bg-base-100/60 text-right focus:border-primary focus:outline-none"
			/>
		</FormField>
		<FormField label="Reihen" stacked>
			<input
				bind:value={$memoryAnzRows}
				type="number"
				min="1"
				class="input input-bordered input-sm w-full bg-base-100/60 text-right focus:border-primary focus:outline-none"
			/>
		</FormField>
		<FormField label="Runden" stacked>
			<input
				bind:value={$memoryAnzRounds}
				type="number"
				min="1"
				class="input input-bordered input-sm w-full bg-base-100/60 text-right focus:border-primary focus:outline-none"
			/>
		</FormField>
	</div>

	<div class="mt-3 flex items-center gap-3">
		<div class="stats stats-horizontal border border-base-content/10 bg-base-100/50">
			<div class="stat px-4 py-2">
				<div class="stat-title text-xs">Karten</div>
				<div class="stat-value readout text-2xl">{totalCards}</div>
			</div>
			<div class="stat px-4 py-2">
				<div class="stat-title text-xs">Paare</div>
				<div class="stat-value readout text-2xl">{Math.floor(totalCards / 2)}</div>
			</div>
		</div>

		{#if isOdd}
			<div class="alert alert-warning py-2 text-sm">
				Ein Memory-Feld braucht eine gerade Kartenzahl.
			</div>
		{/if}
	</div>
</GroupBox>
