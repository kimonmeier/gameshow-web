<script lang="ts">
	import GroupBox from '$lib/components/groupBox/GroupBox.svelte';
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import { buzzers } from '$stores/BuzzerStore';
	import type { PlayerBuzzerModel } from './BuzzerOverviewEntry.model';
	import BuzzerOverviewEntry from './BuzzerOverviewEntry.svelte';
	import Icon from '@iconify/svelte';

	$: buzzerEntries = $buzzers.map<PlayerBuzzerModel>((x, i) => ({
		playerName: $player.find((z) => z.id == x.playerId)?.name ?? 'Unbekannt',
		timeBuzzedInMs: x.buzzerTime,
		differenceInMs: i == 0 ? 0 : x.buzzerTime - $buzzers[0].buzzerTime
	}));
</script>

<GroupBox title="Leaderboard" subtitle="Reihenfolge und Abstand zum Ersten">
	{#if buzzerEntries.length === 0}
		<div class="flex flex-col items-center gap-2 py-10 text-center text-base-content/45">
			<Icon icon="mdi:gesture-tap" width="34" />
			<p class="text-sm">Noch niemand hat gebuzzert.</p>
		</div>
	{:else}
		<ol class="flex flex-col gap-2">
			{#each buzzerEntries as entry, index (entry.playerName)}
				<BuzzerOverviewEntry player={entry} rank={index + 1} />
			{/each}
		</ol>
	{/if}
</GroupBox>
