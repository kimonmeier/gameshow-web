<script lang="ts">
	import type { PlayerModel } from '$lib/models/Player';
	import { gameWinner, maxPointsToWin } from '$lib/stores/GameStore';
	import { gamePoints } from '$lib/stores/gamemaster/PlayerStore';

	export let player: PlayerModel;

	$: gameshowPoints = $gamePoints.find((x) => x.playerId == player.id)?.showPoints ?? 0;
	$: target = $maxPointsToWin > 0 ? $maxPointsToWin : 1;
	/** The bar animates from the pre-win width up to the new one. */
	$: previousPercent = (Math.max(gameshowPoints - 1, 0) / target) * 100;
	$: currentPercent = (gameshowPoints / target) * 100;
	$: cssVarStyles = `--pre-width:${previousPercent}%;--width:${currentPercent}%`;
	$: isWinner = $gameWinner == player.id;
</script>

<div class="flex items-center gap-4">
	<div
		class="flex w-40 shrink-0 items-center justify-center rounded-box border px-4 py-3 text-center text-xl font-bold transition-colors sm:w-52 {isWinner
			? 'border-warning/50 bg-warning/15 text-warning'
			: 'border-primary/25 bg-primary/10 text-base-content'}"
	>
		<span class="truncate">{player.name}</span>
	</div>

	<div
		class="relative h-14 flex-1 overflow-hidden rounded-badge border border-base-content/10 bg-base-300/60"
	>
		<div
			class="h-full rounded-badge bg-gradient-to-r from-primary via-secondary to-accent shadow-glow {isWinner
				? 'winnerAnimation'
				: 'staticBar'}"
			style={cssVarStyles}
		/>
		<span
			class="readout absolute inset-y-0 right-4 flex items-center text-2xl text-base-content drop-shadow"
		>
			{gameshowPoints}
			<span class="ml-1 text-sm text-base-content/45">/ {target}</span>
		</span>
	</div>
</div>

<style>
	.staticBar {
		width: var(--width);
		transition: width 0.8s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.winnerAnimation {
		width: var(--pre-width);
		animation: scoreAnimation 1.1s cubic-bezier(0.22, 1, 0.36, 1) 0.9s 1 forwards;
	}

	@keyframes scoreAnimation {
		0% {
			width: var(--pre-width);
		}
		100% {
			width: var(--width);
		}
	}
</style>
