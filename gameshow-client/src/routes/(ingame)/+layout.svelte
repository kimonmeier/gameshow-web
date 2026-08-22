<script lang="ts">
	import { goto } from '$app/navigation';
	import PlayerCard from '$lib/components/players/PlayerCard.svelte';
	import { isLoggedIn } from '$lib/stores/CredentialStore';
	import { currentPlayer, enemyPlayer } from '$lib/stores/gamemaster/PlayerStore';
	import { onMount } from 'svelte';
	import App from '$services/GameManager';
	import GameScreenContainer from '$lib/components/screen/GameScreenContainer.svelte';

	onMount(() => {
		if (!App.getInstance().isConnected || !$isLoggedIn) {
			goto('/');
		}
	});
</script>

<div class="stage font-display flex h-screen flex-col gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3">
	<!-- The game gets every pixel the player strip does not need. min-h-0 lets
	     it actually shrink instead of pushing the strip off-screen. -->
	<main class="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
		<GameScreenContainer />
	</main>

	<!-- Player strip is capped so a short viewport still leaves room to play. -->
	<footer
		class="grid max-h-[34vh] shrink-0 grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-3"
	>
		<PlayerCard player={$currentPlayer} isRightSide={false} />

		<div class="flex min-w-0 items-center justify-center px-1 sm:min-w-48">
			<slot />
		</div>

		<PlayerCard player={$enemyPlayer} isRightSide={true} />
	</footer>
</div>
