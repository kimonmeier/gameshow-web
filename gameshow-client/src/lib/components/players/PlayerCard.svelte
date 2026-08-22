<script lang="ts">
	import type { PlayerModel } from '$models/Player';
	import PlayerCardEntry from './PlayerCardEntry.svelte';

	export let isRightSide: boolean;
	export let player: PlayerModel | undefined;
</script>

<div class="flex h-full min-w-0 {isRightSide ? 'justify-end' : 'justify-start'}">
	{#if player}
		<PlayerCardEntry {player} {isRightSide} />
	{:else}
		<!-- Placeholder keeps the stage symmetrical before both players join. -->
		<div
			class="flex h-full w-full max-w-[min(30vw,26rem)] items-center justify-center rounded-box border border-dashed border-base-content/15 bg-base-200/30"
		>
			<span class="text-sm text-base-content/30">Warte auf Spieler…</span>
		</div>
	{/if}
</div>
