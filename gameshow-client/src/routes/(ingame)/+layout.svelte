<script lang="ts">
	import { goto } from '$app/navigation';
	import PlayerCard from '$lib/components/players/PlayerCard.svelte';
	import { isLoggedIn } from '$lib/stores/CredentialStore';
	import { currentPlayer, enemyPlayer } from '$lib/stores/gamemaster/PlayerStore';
	import { onMount } from 'svelte';
	import App from '$services/GameManager';
	import GameScreenContainer from '$lib/components/screen/GameScreenContainer.svelte';
	import { colorForPlayer } from '$lib/models/PlayerColor';

	onMount(() => {
		if (!App.getInstance().isConnected || !$isLoggedIn) {
			goto('/');
		}
	});

	// The stage is lit from both corners in the two players' colours, so the
	// duel is legible before anyone reads a name.
	$: leftColor = colorForPlayer($currentPlayer).css;
	$: rightColor = colorForPlayer($enemyPlayer).css;
	$: versusStyle = `--player-left: ${leftColor}; --player-right: ${rightColor};`;
</script>

<div
	class="versus-stage font-display flex h-screen flex-col gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3"
	style={versusStyle}
>
	<!-- The game gets every pixel the player strip does not need. min-h-0 lets
	     it actually shrink instead of pushing the strip off-screen. -->
	<main class="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
		<GameScreenContainer />
	</main>

	<!-- Player strip is capped so a short viewport still leaves room to play. -->
	<footer class="grid max-h-[34vh] shrink-0 grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-3">
		<PlayerCard player={$currentPlayer} isRightSide={false} />

		<div class="flex min-w-0 items-center justify-center px-1 sm:min-w-48">
			<slot />
		</div>

		<PlayerCard player={$enemyPlayer} isRightSide={true} />
	</footer>
</div>

<style>
	.versus-stage {
		position: relative;
		isolation: isolate;
		background-color: oklch(var(--b1));
	}

	/* Each player owns their side of the backdrop. */
	.versus-stage::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -2;
		pointer-events: none;
		background:
			radial-gradient(
				ellipse 70% 90% at 0% 50%,
				color-mix(in oklab, var(--player-left) 30%, transparent) 0%,
				transparent 62%
			),
			radial-gradient(
				ellipse 70% 90% at 100% 50%,
				color-mix(in oklab, var(--player-right) 30%, transparent) 0%,
				transparent 62%
			);
	}

	/* A dark seam down the middle keeps the two halves from blending into mush
	   and reads as the line the players face each other across. */
	.versus-stage::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(
			90deg,
			transparent 0%,
			oklch(var(--b1) / 0.55) 42%,
			oklch(var(--b1) / 0.75) 50%,
			oklch(var(--b1) / 0.55) 58%,
			transparent 100%
		);
	}
</style>
