<script lang="ts">
	import type { GameScreenIngameInfo } from '$lib/models/Game';
	import { gamemasterCamLink } from '$lib/stores/GameStore';
	import VodNinjaWrapper from '../Cam/VodNinjaWrapper.svelte';

	export let info: GameScreenIngameInfo;
</script>

<div class="flex h-full w-full gap-4">
	<!-- Moderator cam is a sidebar here so the game keeps the centre. -->
	<aside class="hidden w-56 shrink-0 flex-col gap-3 xl:flex">
		<div
			class="overflow-hidden rounded-box border border-primary/25 bg-base-200/70 shadow-glow backdrop-blur-sm"
		>
			<div class="aspect-video w-full">
				<VodNinjaWrapper url={$gamemasterCamLink} />
			</div>
		</div>
	</aside>

	<div class="flex min-w-0 flex-1 items-center justify-center">
		<svelte:component this={info.component} />
	</div>
</div>
