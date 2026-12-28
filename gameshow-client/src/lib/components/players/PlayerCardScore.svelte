<script lang="ts">
	import type { ComponentType } from 'svelte';
	import type { PlayerModel } from '$models/Player';
	import { currentGameState } from '$lib/stores/GameStore';
	import MaxScoreEntry from '../scores/MaxScoreEntry.svelte';
	import CountScoreEntry from '../scores/CountScoreEntry.svelte';
	import type { GameScreenInfo } from '$lib/models/Game';
	import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
	import { GameLayout } from 'gameshow-lib/enum/GameLayout';

	export let player: PlayerModel;

	function getScoreElement(game: GameScreenInfo): ComponentType | null {
		if (game.type != ShowScreen.INGAME) {
			return null;
		}

		switch (game.pointLayout) {
			case GameLayout.POINTS_COUNT:
				return CountScoreEntry;
			case GameLayout.POINTS_MAX:
				return MaxScoreEntry;
			case GameLayout.NO_POINTS:
			default:
				return null;
		}
	}

	function getMaxPoints(game: GameScreenInfo): number {
		return game.type == ShowScreen.INGAME ? game.maxPoints : 0;
	}

	$: currentScoreType = getScoreElement($currentGameState);
	$: maxPoints = getMaxPoints($currentGameState);
</script>

<!-- The player's name is drawn by the card itself; this slot is score-only, so
     it renders nothing outside a game rather than repeating the name. -->
{#if currentScoreType}
	<div class="flex shrink-0 items-center">
		<svelte:component this={currentScoreType} playerid={player.id} {maxPoints} />
	</div>
{/if}
