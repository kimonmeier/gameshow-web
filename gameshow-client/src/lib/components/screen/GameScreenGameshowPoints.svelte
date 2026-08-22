<script lang="ts">
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import GameScreenPlayerPoints from './GameScreenPlayerPoints.svelte';
</script>

<div class="flex w-full max-w-4xl flex-col gap-6">
	<h2 class="text-center text-4xl tracking-wide text-base-content/85">Punktestand</h2>

	<div class="flex flex-col gap-5">
		{#each $player as entry (entry.id)}
			<GameScreenPlayerPoints player={entry} />
		{/each}
	</div>
</div>
