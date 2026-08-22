<script lang="ts">
	import VodNinjaWrapper from '../Cam/VodNinjaWrapper.svelte';
	import { gameMasterStreamerName, gamemasterCamLink } from '$lib/stores/GameStore';
	import Icon from '@iconify/svelte';
</script>

<div class="flex h-full w-full max-w-6xl flex-col gap-4 lg:flex-row">
	<!-- Moderator cam leads; chat sits alongside it. -->
	<div class="flex min-h-0 flex-[3] flex-col gap-4">
		<div
			class="overflow-hidden rounded-box border border-primary/25 bg-base-200/70 shadow-glow backdrop-blur-sm"
		>
			<div class="aspect-video w-full">
				<VodNinjaWrapper url={$gamemasterCamLink} />
			</div>
		</div>

		<div
			class="flex items-center justify-center gap-3 rounded-box border border-base-content/10 bg-base-200/50 px-6 py-4 backdrop-blur-sm"
		>
			<span class="loading loading-ring loading-md text-primary" />
			<span class="text-2xl tracking-wide">Gleich geht es weiter…</span>
		</div>
	</div>

	<aside
		class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-box border border-base-content/10 bg-base-200/60 backdrop-blur-sm lg:max-w-sm"
	>
		<header
			class="flex items-center gap-2 border-b border-base-content/10 px-4 py-2.5 text-base-content/70"
		>
			<Icon icon="mdi:twitch" width="18" class="text-secondary" />
			<span class="font-sans text-xs font-semibold uppercase tracking-[0.18em]">Chat</span>
		</header>
		<iframe
			class="min-h-0 w-full flex-1 border-0"
			src="https://www.giambaj.it/twitch/jchat/v2/?channel={$gameMasterStreamerName}&animate=true&hide_commands=true&size=1&font=1&shadow=1"
			title="Twitch Chat"
		/>
	</aside>
</div>
