<script lang="ts">
	import { gameWinner } from '$lib/stores/GameStore';
	import { player } from '$lib/stores/gamemaster/PlayerStore';
	import Icon from '@iconify/svelte';

	$: winner = $player.find((x) => x.id == $gameWinner);
</script>

<div class="flex flex-col items-center gap-6 text-center">
	<div class="animate-title-in text-warning drop-shadow-[0_0_45px_oklch(var(--wa)/0.55)]">
		<Icon icon="mdi:trophy" width="120" />
	</div>

	<p class="animate-rise-in font-sans text-sm font-semibold uppercase tracking-[0.3em] text-base-content/50">
		Sieger der Show
	</p>

	<h1
		class="animate-title-in bg-gradient-to-br from-warning via-secondary to-primary bg-clip-text text-6xl font-bold text-transparent sm:text-8xl"
		style="animation-delay: 200ms"
	>
		{winner?.name ?? 'Unbekannt'}
	</h1>
</div>
