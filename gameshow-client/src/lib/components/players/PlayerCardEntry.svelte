<script lang="ts">
	import { buzzerTimeRemaining, buzzers } from '$lib/stores/BuzzerStore';
	import type { PlayerModel } from '$models/Player';
	import VodNinjaWrapper from '../Cam/VodNinjaWrapper.svelte';
	import PlayerCardScore from './PlayerCardScore.svelte';

	export let isRightSide: boolean;
	export let player: PlayerModel;

	/** True while this player holds the first buzz of the round. */
	$: isPressed = $buzzers.at(0)?.playerId == player.id;
	$: isCountingDown = $buzzerTimeRemaining != null && isPressed;
</script>

<div
	class="flex h-full w-full items-end gap-2 {isRightSide ? 'flex-row-reverse' : 'flex-row'}"
>
	<!-- Width follows the available height so the cam never forces the strip
	     taller than the layout allows. -->
	<div
		class="flex h-full max-w-[min(30vw,26rem)] flex-col overflow-hidden rounded-box border transition-all duration-300 {isCountingDown
			? 'animate-buzz-pulse border-error/60'
			: 'border-primary/25'} bg-base-200/70 backdrop-blur-sm"
	>
		<div class="min-h-0 flex-1 bg-base-300/60">
			<VodNinjaWrapper url={player.link} />
		</div>

		<div
			class="flex shrink-0 items-center justify-between gap-3 border-t border-base-content/10 px-3 py-1.5"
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
