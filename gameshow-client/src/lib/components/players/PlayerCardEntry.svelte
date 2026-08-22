<script lang="ts">
	import { buzzerTimeRemaining, buzzers } from '$lib/stores/BuzzerStore';
	import type { PlayerModel } from '$models/Player';
	import VodNinjaWrapper from '../Cam/VodNinjaWrapper.svelte';
	import PlayerCardScore from './PlayerCardScore.svelte';
	import { colorForPlayer } from '$lib/models/PlayerColor';

	export let isRightSide: boolean;
	export let player: PlayerModel;

	/** True while this player holds the first buzz of the round. */
	$: isPressed = $buzzers.at(0)?.playerId == player.id;
	$: isCountingDown = $buzzerTimeRemaining != null && isPressed;
	$: color = colorForPlayer(player);
	$: colorStyle = `--player: ${color.css}; --player-contrast: ${color.contrastCss};`;
</script>

<div
	class="flex h-full w-full items-end gap-2 {isRightSide ? 'flex-row-reverse' : 'flex-row'}"
	style={colorStyle}
>
	<!-- Width follows the available height so the cam never forces the strip
	     taller than the layout allows. -->
	<div
		class="player-frame flex h-full max-w-[min(30vw,26rem)] flex-col overflow-hidden rounded-box border bg-base-200/70 backdrop-blur-sm transition-all duration-300"
		class:is-buzzing={isCountingDown}
	>
		<div class="min-h-0 flex-1 bg-base-300/60">
			<VodNinjaWrapper url={player.link} />
		</div>

		<div
			class="name-bar flex shrink-0 items-center justify-between gap-3 border-t border-base-content/10 px-3 py-1.5"
		>
			<span class="min-w-0 truncate text-base font-bold tracking-wide sm:text-lg">
				{player.name}
			</span>
			<PlayerCardScore {player} />
		</div>
	</div>

	{#if isCountingDown}
		<!-- Buzz countdown, only rendered while it is actually running. -->
		<div
			class="mb-2 flex aspect-square h-[38%] min-h-12 shrink-0 items-center justify-center rounded-full bg-error text-error-content shadow-buzz"
		>
			<span class="readout text-3xl">{$buzzerTimeRemaining}</span>
		</div>
	{/if}
</div>

<style>
	/* The frame carries the player's identity colour, so a viewer can match a
	   card to its marker on the map without reading either. */
	.player-frame {
		border-color: color-mix(in oklab, var(--player) 55%, transparent);
		box-shadow: 0 0 32px -10px color-mix(in oklab, var(--player) 70%, transparent);
	}

	.name-bar {
		background: linear-gradient(
			90deg,
			color-mix(in oklab, var(--player) 22%, transparent) 0%,
			transparent 85%
		);
	}

	.is-buzzing {
		border-color: oklch(var(--er) / 0.6);
		animation: buzz-pulse 1.6s ease-in-out infinite;
	}

	@keyframes buzz-pulse {
		0%,
		100% {
			box-shadow: 0 0 40px 6px oklch(var(--er) / 0.35);
		}
		50% {
			box-shadow: 0 0 70px 18px oklch(var(--er) / 0.75);
		}
	}
</style>
