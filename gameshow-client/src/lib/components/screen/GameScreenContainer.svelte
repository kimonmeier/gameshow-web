<script lang="ts">
	import { currentGameState } from '$lib/stores/GameStore';
	import GameScreenPause from './GameScreenPause.svelte';
	import GameScreenNextGame from './GameScreenNextGame.svelte';
	import type {
		GameScreenInfo,
		GameScreenIngameInfo,
		GameScreenNextGameInfo
	} from '$lib/models/Game';
	import GameScreenIngame from './GameScreenIngame.svelte';
	import GameScreenGameshowPoints from './GameScreenGameshowPoints.svelte';
	import GameScreenWinner from './GameScreenWinner.svelte';
	import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';

	$: screenType = $currentGameState.type;

	function getScreenType(screenType: ShowScreen.NEXT_GAME): GameScreenNextGameInfo;
	function getScreenType(screenType: ShowScreen.INGAME): GameScreenIngameInfo;
	function getScreenType(screenType: ShowScreen): GameScreenInfo {
		return $currentGameState;
	}
</script>

<!-- Keyed so each screen change replays its entrance animation. -->
{#key screenType}
	<div class="flex h-full w-full animate-fade-in items-center justify-center">
		{#if screenType == ShowScreen.PAUSE}
			<GameScreenPause />
		{:else if screenType == ShowScreen.NEXT_GAME}
			<GameScreenNextGame info={getScreenType(screenType)} />
		{:else if screenType == ShowScreen.INGAME}
			<GameScreenIngame info={getScreenType(screenType)} />
		{:else if screenType == ShowScreen.SHOW_POINTS}
			<GameScreenGameshowPoints />
		{:else if screenType == ShowScreen.WINNER_SCREEN}
			<GameScreenWinner />
		{/if}
	</div>
{/key}
