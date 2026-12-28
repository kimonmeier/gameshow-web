<script lang="ts">
	import { BodyRow, DataColumn } from 'svelte-headless-table';
	import Icon from '@iconify/svelte';

	type Item = $$Generic;

	export let row: BodyRow<Item>;
	export let column: DataColumn<Item>;
	export let value: unknown;
	export let onUpdateValue: (rowDataId: string, columnId: string, newValue: unknown) => void;

	let isEditing = false;
	let inputElement: HTMLInputElement | undefined;

	$: if (isEditing) {
		inputElement?.focus();
	}

	const handleCancel = () => {
		isEditing = false;
	};

	const handleSubmit = () => {
		isEditing = false;
		if (row.isData()) {
			onUpdateValue(row.dataId, column.id, value);
		}
	};
</script>

{#if !isEditing}
	<button
		type="button"
		class="group flex w-full items-center gap-2 rounded-btn px-2 py-1 text-left transition-colors hover:bg-base-content/10"
		on:click={() => (isEditing = true)}
	>
		<span class="truncate">{value}</span>
		<Icon
			icon="mdi:pencil-outline"
			width="14"
			class="ml-auto shrink-0 opacity-0 transition-opacity group-hover:opacity-60"
		/>
	</button>
{:else}
	<form class="flex items-center gap-1" on:submit|preventDefault={handleSubmit}>
		<input
			bind:this={inputElement}
			bind:value
			class="input input-bordered input-xs w-full min-w-0 focus:border-primary focus:outline-none"
			type="text"
			on:keydown={(e) => e.key === 'Escape' && handleCancel()}
		/>
		<button type="submit" class="btn btn-ghost btn-xs text-success" aria-label="Speichern">
			<Icon icon="mdi:check" width="16" />
		</button>
		<button type="button" class="btn btn-ghost btn-xs text-error" aria-label="Abbrechen" on:click={handleCancel}>
			<Icon icon="mdi:close" width="16" />
		</button>
	</form>
{/if}
