<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import Icon from '@iconify/svelte';

	/** Shown under the number, and used to label the buttons. */
	export let label: string;
	export let value: number;

	const dispatch = createEventDispatcher<{ adjust: number }>();
</script>

<div class="flex items-center justify-between gap-2 rounded-btn bg-base-200/60 p-1.5">
	<button
		class="btn btn-circle btn-ghost btn-xs text-error hover:bg-error/15"
		aria-label="{label}punkt abziehen"
		on:click={() => dispatch('adjust', -1)}
	>
		<Icon icon="mdi:minus" width="16" />
	</button>

	<div class="text-center leading-none">
		<div class="readout text-lg">{value}</div>
		<div class="text-[0.65rem] uppercase tracking-wider text-base-content/45">{label}</div>
	</div>

	<button
		class="btn btn-circle btn-ghost btn-xs text-success hover:bg-success/15"
		aria-label="{label}punkt hinzufügen"
		on:click={() => dispatch('adjust', 1)}
	>
		<Icon icon="mdi:plus" width="16" />
	</button>
</div>
