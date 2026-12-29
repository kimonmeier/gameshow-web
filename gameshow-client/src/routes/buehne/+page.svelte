<script lang="ts">
	import Lost from '$lib/components/Lost.svelte';
	import Stage from '$lib/components/Stage.svelte';
	import { session } from '$lib/session.svelte';
</script>

<svelte:head><title>Gameshow · Bühne</title></svelte:head>

{#if session.view}
	<Stage view={session.view} />
	<Lost view={session.view} />
{/if}
