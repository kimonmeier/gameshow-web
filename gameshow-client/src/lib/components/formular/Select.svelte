<script lang="ts" context="module">
	export type Option<T> = {
		label: string;
		value: T;
	};
</script>

<script lang="ts">
	type T = $$Generic;

	export let id = '';
	export let options: Option<T>[] = [];
	export let value: T | null = null;
	export let disabled = false;
	export let size: 'xs' | 'sm' | 'md' = 'sm';
	export let placeholder: string | undefined = undefined;

	let className = '';
	export { className as class };

	const sizes = { xs: 'select-xs', sm: 'select-sm', md: '' } as const;
</script>

<select
	bind:value
	{id}
	{disabled}
	class="select select-bordered {sizes[size]} w-full bg-base-100/70 font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 {className}"
	on:change
	on:blur
>
	{#if placeholder}
		<option disabled selected value={null}>{placeholder}</option>
	{/if}
	{#each options as option}
		<option value={option.value}>{option.label}</option>
	{/each}
</select>
