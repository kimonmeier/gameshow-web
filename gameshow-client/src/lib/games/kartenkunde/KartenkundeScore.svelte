<script lang="ts">
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import { playersLockedIn, roundResult, roundsWon } from './stores';
	import { colorForPlayerId } from '$lib/models/PlayerColor';
	import Icon from '@iconify/svelte';

	function nameOf(playerId: string): string {
		return $player.find((x) => x.id == playerId)?.name ?? 'Unbekannt';
	}

	/** Same colour the player wears on their card and on their map pin. */
	function dotStyle(playerId: string): string {
		return `background: ${colorForPlayerId($player, playerId).css}`;
	}
</script>

<div class="flex flex-col gap-3">
	{#if $roundsWon.length > 0}
		<div class="rounded-box border border-base-content/10 bg-base-200/60 p-3 backdrop-blur-sm">
			<h3 class="panel-title mb-2 font-sans">Runden</h3>
			<div class="flex flex-col gap-1.5">
				{#each $roundsWon as score (score.playerId)}
					<div class="flex items-center gap-2">
						<span
							class="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
							style={dotStyle(score.playerId)}
						/>
						<span class="min-w-0 flex-1 truncate text-lg">{nameOf(score.playerId)}</span>
						<span class="readout rounded-badge bg-base-100/60 px-2.5 py-0.5">
							{score.roundsWon}
						</span>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	{#if $roundResult}
		<!-- Distances only exist after the reveal. -->
		<div
			class="animate-rise-in rounded-box border border-base-content/10 bg-base-200/60 p-3 backdrop-blur-sm"
		>
			<h3 class="panel-title mb-2 font-sans">Abstand</h3>
			<div class="flex flex-col gap-1.5">
				{#each $roundResult.guesses as guess (guess.playerId)}
					<div
						class="flex items-center gap-2 rounded-btn px-2 py-1.5 {guess.playerId ===
						$roundResult.winnerId
							? 'bg-success/15 text-success'
							: ''}"
					>
						<span
							class="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
							style={dotStyle(guess.playerId)}
						/>
						{#if guess.playerId === $roundResult.winnerId}
							<Icon icon="mdi:trophy" width="16" class="shrink-0" />
						{/if}
						<span class="min-w-0 flex-1 truncate">{nameOf(guess.playerId)}</span>
						<span class="readout text-sm">{Math.round(guess.distanceKm)} km</span>
					</div>
				{/each}
			</div>

			{#if $roundResult.winnerId == null}
				<p class="mt-2 text-center text-xs text-base-content/45">Unentschieden</p>
			{/if}
		</div>
	{:else if $playersLockedIn.length > 0}
		<div class="rounded-box border border-base-content/10 bg-base-200/60 p-3 backdrop-blur-sm">
			<h3 class="panel-title mb-2 font-sans">Eingeloggt</h3>
			<div class="flex flex-col gap-1.5">
				{#each $playersLockedIn as playerId (playerId)}
					<div class="flex items-center gap-2 text-success">
						<span
							class="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
							style={dotStyle(playerId)}
						/>
						<Icon icon="mdi:check-circle" width="16" />
						<span class="truncate">{nameOf(playerId)}</span>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</div>
