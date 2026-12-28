<script lang="ts">
	/** Heading shown at the top of the panel. */
	export let title = '';
	/** Optional one-line description under the heading. */
	export let subtitle: string | undefined = undefined;
	/** Drops the surface styling, for nesting inside another card. */
	export let flush = false;

	let cssClass = '';
	export { cssClass as class };
</script>

<section
	class="{flush
		? 'rounded-box border border-base-content/10 bg-base-100/40'
		: 'card border border-base-content/10 bg-base-200/60 shadow-lg'} mb-4 backdrop-blur-sm"
>
	<div class="card-body gap-3 p-4 sm:p-5">
		{#if title}
			<header class="flex items-baseline justify-between gap-3">
				<div>
					<h2 class="panel-title">{title}</h2>
					{#if subtitle}
						<p class="mt-0.5 text-sm text-base-content/55">{subtitle}</p>
					{/if}
				</div>
				<slot name="actions" />
			</header>
		{/if}
		<div class="flex flex-col {cssClass}">
			<slot />
		</div>
	</div>
</section>
