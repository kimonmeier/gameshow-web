<script lang="ts">
	/**
	 * Wörter zum Mitklicken beim Aufsagen. Ein Klick markiert alles bis zu diesem Wort,
	 * nochmals auf das letzte nimmt es zurück.
	 */
	let {
		words,
		said,
		mistake = null,
		disabled = false,
		onsaid,
	}: {
		words: (string | null)[];
		said: number;
		mistake?: number | null;
		disabled?: boolean;
		onsaid: (count: number) => void;
	} = $props();
</script>

<div>
	{#each words as word, at (at)}
		<button
			type="button"
			class={[at < said && 'good', at === mistake && 'bad']}
			{disabled}
			onclick={() => onsaid(said === at + 1 ? at : at + 1)}>{word}</button
		>
	{/each}
</div>

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	button {
		padding: 0.35rem 0.65rem;
		border: 0;
		border-radius: 0.45rem;
		background: #2d2745;
		color: #ece9f7;
		font: 600 1.15rem var(--font-ui);
		cursor: pointer;
	}
	button:disabled {
		cursor: default;
	}
	button:hover:not(:disabled) {
		filter: brightness(1.2);
	}
	.good {
		background: #34d399;
		color: #022c22;
	}
	.bad {
		background: #fb7185;
		color: #3f0713;
	}
</style>
