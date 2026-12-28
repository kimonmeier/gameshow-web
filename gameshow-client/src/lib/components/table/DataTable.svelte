<script lang="ts" generics="T extends { id: string }">
	import { createEventDispatcher } from 'svelte';
	import { Column, createTable, Render, Subscribe, Table } from 'svelte-headless-table';
	import type { Writable } from 'svelte/store';
	import Icon from '@iconify/svelte';

	const dispatcher = createEventDispatcher<{ deleteRow: string; createRow: void }>();

	export let data: Writable<T[]>;
	export const table: Table<T> = createTable(data);
	export let columns: Column<T>[];
	export let allowDelete: boolean;
	/** Label on the create button. */
	export let createLabel = 'Hinzufügen';
	/** Shown when there is nothing in the table yet. */
	export let emptyMessage = 'Noch keine Einträge.';

	const { headerRows, rows, tableAttrs, tableBodyAttrs } = table.createViewModel(columns, {
		rowDataId: (val) => val.id
	});

	function deleteRow(id: string) {
		data.update((x) => x.filter((z) => z.id != id));
		dispatcher('deleteRow', id);
	}

	function createRow() {
		dispatcher('createRow');
	}
</script>

<div class="flex flex-col gap-3">
	<div class="overflow-x-auto rounded-box border border-base-content/10 bg-base-100/40">
		<table {...$tableAttrs} class="table table-sm">
			<thead>
				{#each $headerRows as headerRow (headerRow.id)}
					<Subscribe rowAttrs={headerRow.attrs()} let:rowAttrs>
						<tr {...rowAttrs} class="border-base-content/10">
							{#each headerRow.cells as cell (cell.id)}
								<Subscribe attrs={cell.attrs()} let:attrs props={cell.props()}>
									<th
										{...attrs}
										class="bg-base-200/60 text-xs font-semibold uppercase tracking-wider text-base-content/60"
									>
										<Render of={cell.render()} />
									</th>
								</Subscribe>
							{/each}
							{#if allowDelete}
								<th class="w-12 bg-base-200/60" />
							{/if}
						</tr>
					</Subscribe>
				{/each}
			</thead>
			<tbody {...$tableBodyAttrs}>
				{#each $rows as row (row.id)}
					{@const dataId = row.isData() ? row.original.id : null}
					<Subscribe rowAttrs={row.attrs()} let:rowAttrs>
						<tr {...rowAttrs} class="border-base-content/5 transition-colors hover:bg-base-content/5">
							{#each row.cells as cell (cell.id)}
								<Subscribe attrs={cell.attrs()} let:attrs>
									<td {...attrs} class="align-middle">
										<Render of={cell.render()} />
									</td>
								</Subscribe>
							{/each}
							{#if allowDelete && dataId != null}
								<td class="w-12 text-right">
									<button
										class="btn btn-ghost btn-xs text-error hover:bg-error/15"
										aria-label="Zeile löschen"
										on:click={() => deleteRow(dataId)}
									>
										<Icon icon="mdi:trash-can-outline" width="16" />
									</button>
								</td>
							{/if}
						</tr>
					</Subscribe>
				{:else}
					<tr>
						<td colspan="99" class="py-8 text-center text-sm text-base-content/45">
							{emptyMessage}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<button class="btn btn-primary btn-sm gap-2 self-start normal-case" on:click={createRow}>
		<Icon icon="mdi:plus" width="18" />
		{createLabel}
	</button>
</div>
