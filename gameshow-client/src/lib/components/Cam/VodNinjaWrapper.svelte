<script lang="ts">
	import Icon from '@iconify/svelte';

	export let url: string | null;
</script>

{#if url}
	<iframe
		allow="autoplay;fullscreen;"
		class="h-full w-full border-0"
		src="{url}&cleanoutput&transparent&as&videobitrate=6000"
		title="Kamera"
	/>
{:else}
	<div
		class="flex h-full w-full flex-col items-center justify-center gap-2 bg-base-300/40 text-base-content/25"
	>
		<Icon icon="mdi:camera-off-outline" width="42" />
		<span class="text-xs font-medium uppercase tracking-widest">Keine Kamera</span>
	</div>
{/if}
