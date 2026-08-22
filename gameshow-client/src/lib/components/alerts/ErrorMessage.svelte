<script lang="ts">
	import Icon from '@iconify/svelte';

	export let message: string | undefined;
	/** Shown above the message as a bold lead-in. */
	export let title = 'Es ist ein Fehler aufgetreten';
</script>

{#if message}
	<div role="alert" class="alert alert-error animate-rise-in shadow-lg">
		<Icon icon="mdi:alert-circle-outline" width="22" />
		<div class="min-w-0">
			<h3 class="font-semibold">{title}</h3>
			<p class="text-sm opacity-85">{message}</p>
		</div>
		<slot name="action" />
	</div>
{/if}
