<script lang="ts">
	import GroupBox from '$lib/components/groupBox/GroupBox.svelte';
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import GenericTabSteuerungPlayer from './GenericTabSteuerungPlayer.svelte';
	import Icon from '@iconify/svelte';
</script>

<GroupBox title="Steuerung" subtitle="Wer darf gerade eingeben?">
	{#if $player.length === 0}
		<div class="flex flex-col items-center gap-2 py-8 text-center text-base-content/45">
			<Icon icon="mdi:gesture-tap-button" width="32" />
			<p class="text-sm">Noch keine Spieler verbunden.</p>
		</div>
	{:else}
		<div class="flex flex-col gap-2">
			{#each $player as entry (entry.id)}
				<GenericTabSteuerungPlayer player={entry} />
			{/each}
		</div>
	{/if}
</GroupBox>
