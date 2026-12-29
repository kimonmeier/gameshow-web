<script lang="ts">
	/** Ein Morsezeichen als Punkte und Striche. */
	let { code }: { code: string } = $props();
</script>

<span aria-label={code}>
	{#each [...code] as sign, at (at)}<i class={[sign === '-' && 'long']}></i>{/each}
</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 0.22em;
	}
	i {
		width: 0.34em;
		height: 0.34em;
		border-radius: 1em;
		background: currentColor;
	}
	.long {
		width: 0.95em;
	}
</style>
