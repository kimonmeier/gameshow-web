<script lang="ts">
	export let label: string;
	/** Optional helper text under the control. */
	export let hint: string | undefined = undefined;
	/** Stack label above the control instead of beside it. */
	export let stacked = false;

	let className = '';
	export { className as class };
</script>

{#if stacked}
	<div class="form-control w-full {className}">
		<label class="label pb-1" for={label}>
			<span class="label-text font-medium">{label}</span>
		</label>
		<slot />
		{#if hint}
			<span class="label-text-alt mt-1 text-base-content/50">{hint}</span>
		{/if}
	</div>
{:else}
	<div class="form-control w-full {className}">
		<div class="flex flex-wrap items-center gap-3 py-1.5">
			<label class="min-w-40 shrink-0 text-sm font-medium text-base-content/75" for={label}>
				{label}
			</label>
			<div class="flex min-w-0 flex-1 items-center gap-2">
				<slot />
			</div>
		</div>
		{#if hint}
			<span class="label-text-alt pl-[11.5rem] text-base-content/50">{hint}</span>
		{/if}
	</div>
{/if}
