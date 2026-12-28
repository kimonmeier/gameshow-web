<script lang="ts">
	import { gameshowControlType } from '$lib/stores/GameStore';
	import App from '$services/GameManager';

	function beforeUnload(eventargs: BeforeUnloadEvent) {
		App.getInstance().stopApp();
	}
</script>

<svelte:window on:beforeunload={beforeUnload} />

{#if gameshowControlType}
	<svelte:component this={$gameshowControlType} />
{/if}
