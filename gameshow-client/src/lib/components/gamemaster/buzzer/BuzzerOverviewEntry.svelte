<script lang="ts">
	import type { PlayerBuzzerModel } from './BuzzerOverviewEntry.model';
	import Icon from '@iconify/svelte';

	export let player: PlayerBuzzerModel;
	export let rank = 1;

	$: buzzedTime = new Date(player.timeBuzzedInMs);
	$: isFirst = rank === 1;

	/** Gap to the first buzz, as +m:ss.mmm. */
	function formatGap(ms: number): string {
		const diff = new Date(ms);
		const minutes = diff.getUTCMinutes().toString().padStart(2, '0');
		const seconds = diff.getUTCSeconds().toString().padStart(2, '0');
		const millis = diff.getUTCMilliseconds().toString().padStart(3, '0');
		return `+${minutes}:${seconds}.${millis}`;
	}
</script>

<li
	class="flex items-center gap-3 rounded-box border p-3 transition-colors {isFirst
		? 'border-warning/40 bg-warning/10'
		: 'border-base-content/10 bg-base-100/50'}"
>
	<div
		class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold {isFirst
			? 'bg-warning text-warning-content'
			: 'bg-base-content/10 text-base-content/60'}"
	>
		{#if isFirst}
			<Icon icon="mdi:trophy" width="16" />
		{:else}
			{rank}
		{/if}
	</div>

	<span class="min-w-0 flex-1 truncate font-semibold">{player.playerName}</span>

	<span class="readout hidden text-xs text-base-content/45 sm:inline">
		{buzzedTime.toLocaleTimeString()}
	</span>

	<span class="readout w-24 text-right text-sm {isFirst ? 'text-warning' : 'text-base-content/70'}">
		{isFirst ? 'Erster' : formatGap(player.differenceInMs)}
	</span>
</li>
