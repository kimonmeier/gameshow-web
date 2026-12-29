<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Rahmen für die Bedienung des Gamemasters: oben der Stand, unten die Knöpfe. */
	let {
		title,
		note = '',
		children,
		actions,
	}: { title: string; note?: string; children?: Snippet; actions: Snippet } = $props();
</script>

<section>
	<header>
		<h2>{title}</h2>
		{#if note}<p>{note}</p>{/if}
	</header>
	{#if children}<div class="body">{@render children()}</div>{/if}
	<footer>{@render actions()}</footer>
</section>

<style>
	section {
		display: grid;
		gap: 1rem;
	}
	h2 {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 700;
		text-wrap: balance;
	}
	p {
		margin: 0.25rem 0 0;
		color: var(--muted);
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
</style>
