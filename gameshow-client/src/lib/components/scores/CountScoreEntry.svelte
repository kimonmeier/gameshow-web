<script lang="ts">
	import { gamePoints } from '$lib/stores/gamemaster/PlayerStore';

	export let playerid: string;
	/** Accepted for interface parity with MaxScoreEntry; unused here. */
	export const maxPoints: number = 0;

	$: points = $gamePoints.find((x) => x.playerId == playerid)?.gamePoints ?? 0;
</script>

<span
	class="readout inline-flex min-w-10 items-center justify-center rounded-badge bg-primary/20 px-3 py-0.5 text-xl text-primary ring-1 ring-primary/30"
>
	{points}
</span>
