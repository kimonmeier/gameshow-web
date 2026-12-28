<script lang="ts">
	import { memoryAnzCol, memoryAnzRows } from './stores';
	import MemoryCard from './MemoryCard.svelte';

	function range(count: number): number[] {
		return Array.from({ length: count }, (_, index) => index);
	}

	$: cols = range($memoryAnzCol);
	$: rows = range($memoryAnzRows);
</script>

{#if cols.length === 0 || rows.length === 0}
	<div class="flex flex-col items-center gap-3 text-base-content/35">
		<span class="loading loading-ring loading-lg text-primary" />
		<p class="text-lg">Warte auf das Spielfeld…</p>
	</div>
{:else}
	<!-- The board scales to whatever space the stage gives it: the frame keeps
	     the grid's aspect ratio and is capped by both the available height and
	     width, so it can never overflow off-screen on a short viewport. -->
	<div
		class="grid max-h-full max-w-full place-items-center overflow-hidden rounded-box border border-primary/25 bg-base-200/60 p-2 shadow-glow backdrop-blur-sm sm:p-3"
		style="aspect-ratio: {cols.length} / {rows.length}; height: 100%;"
	>
		<div
			class="grid h-full w-full gap-1.5 sm:gap-2"
			style="grid-template-columns: repeat({cols.length}, minmax(0, 1fr)); grid-template-rows: repeat({rows.length}, minmax(0, 1fr));"
		>
			{#each rows as row}
				{#each cols as col}
					<MemoryCard x={col} y={row} />
				{/each}
			{/each}
		</div>
	</div>
{/if}
