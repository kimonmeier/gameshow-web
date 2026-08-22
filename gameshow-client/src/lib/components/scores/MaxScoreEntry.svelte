<script lang="ts">
	import { gamePoints } from '$lib/stores/gamemaster/PlayerStore';
	import SinglePointEntry from './SinglePointEntry.svelte';

	export let playerid: string;
	/** How many pips to draw in total. */
	export let maxPoints: number;

	function createArray(max: number, currentPoints: number): boolean[] {
		const array: boolean[] = [];
		for (let index = 0; index < max; index++) {
			array.push(currentPoints > index);
		}

		return array;
	}

	$: points = $gamePoints.find((x) => x.playerId == playerid)?.gamePoints ?? 0;
	$: pointsToDisplay = createArray(maxPoints, points);
</script>

<div class="flex items-center gap-1.5">
	{#each pointsToDisplay as point}
		<SinglePointEntry isFilled={point} />
	{/each}
</div>
