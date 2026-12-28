<script lang="ts">
	import type { TabInfo } from './Tabs.types';

	type T = $$Generic;

	export let items: TabInfo<T>[] = [];
	export let activeTabValue: T;

	let className = '';
	export { className as class };

	const handleClick = (tabValue: T) => () => (activeTabValue = tabValue);
</script>

<div class="flex h-full flex-col {className}">
	<div
		role="tablist"
		class="tabs tabs-boxed sticky top-0 z-20 gap-1 rounded-box border border-base-content/10 bg-base-200/80 p-1.5 backdrop-blur-md"
	>
		{#each items as item (item.value)}
			<button
				role="tab"
				aria-selected={activeTabValue === item.value}
				class="tab gap-2 font-medium transition-all duration-200 {activeTabValue === item.value
					? 'tab-active !bg-primary !text-primary-content shadow-glow'
					: 'hover:bg-base-content/5'}"
				on:click={handleClick(item.value)}
			>
				{item.label}
			</button>
		{/each}
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto pt-4">
		{#each items as item (item.value)}
			{#if activeTabValue === item.value}
				<div class="animate-rise-in">
					<svelte:component this={item.component} />
				</div>
			{/if}
		{/each}
	</div>
</div>
