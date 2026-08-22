<script lang="ts">
	import FormField from '$components/formular/FormField.svelte';
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import { kartenkunde } from './manager';
	import {
		currentQuestion,
		currentQuestionNumber,
		gamemasterAnswerPreview,
		kartenkundePointsToWin,
		playersLockedIn,
		roundResult,
		roundsWon,
		totalQuestions
	} from './stores';
	import Icon from '@iconify/svelte';

	function nameOf(playerId: string): string {
		return $player.find((x) => x.id == playerId)?.name ?? 'Unbekannt';
	}
</script>

<GroupBox title="Steuerung" subtitle="Runde auflösen und weiterschalten">
	<FormField label="Runden zum Sieg" stacked>
		<input
			type="number"
			min="1"
			bind:value={$kartenkundePointsToWin}
			class="input input-bordered input-sm w-full bg-base-100/60 text-right focus:border-primary focus:outline-none"
		/>
	</FormField>

	{#if $currentQuestion}
		<div class="mt-3 rounded-box border border-base-content/10 bg-base-100/50 p-3">
			<div class="mb-2 flex items-center gap-2">
				<span class="badge badge-primary badge-sm font-semibold">
					{$currentQuestionNumber} / {$totalQuestions}
				</span>
				<span class="min-w-0 flex-1 truncate font-medium">{$currentQuestion}</span>
			</div>

			{#if $gamemasterAnswerPreview}
				<div class="flex items-center gap-2 text-sm text-base-content/55">
					<Icon icon="mdi:eye-outline" width="15" />
					<span class="readout">
						{$gamemasterAnswerPreview.lat.toFixed(3)}, {$gamemasterAnswerPreview.lng.toFixed(3)}
					</span>
					<span class="text-xs opacity-60">(nur für dich sichtbar)</span>
				</div>
			{/if}

			<div class="mt-2 flex flex-wrap items-center gap-1.5">
				<span class="text-xs text-base-content/45">Eingeloggt:</span>
				{#if $playersLockedIn.length === 0}
					<span class="text-xs text-base-content/35">niemand</span>
				{:else}
					{#each $playersLockedIn as playerId (playerId)}
						<span class="badge badge-success badge-sm gap-1">
							<Icon icon="mdi:check" width="11" />
							{nameOf(playerId)}
						</span>
					{/each}
				{/if}
			</div>
		</div>
	{/if}

	{#if $roundsWon.length > 0}
		<div class="mt-3 flex flex-wrap gap-2">
			{#each $roundsWon as score (score.playerId)}
				<div
					class="flex items-center gap-2 rounded-badge border border-base-content/10 bg-base-100/50 px-3 py-1"
				>
					<span class="text-sm">{nameOf(score.playerId)}</span>
					<span class="readout text-primary">{score.roundsWon}</span>
				</div>
			{/each}
		</div>
	{/if}

	<div class="mt-4 grid gap-2 sm:grid-cols-2">
		<button
			class="btn btn-secondary gap-2 normal-case"
			disabled={$roundResult != null}
			on:click={() => kartenkunde().reveal()}
		>
			<Icon icon="mdi:eye-outline" width="18" />
			Auflösen
		</button>
		<button class="btn btn-primary gap-2 normal-case" on:click={() => kartenkunde().nextQuestion()}>
			<Icon icon="mdi:skip-next-outline" width="18" />
			Nächste Frage
		</button>
	</div>
</GroupBox>
