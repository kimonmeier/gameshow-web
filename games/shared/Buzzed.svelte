<script lang="ts">
	/** Wer gerade antwortet, gross und in Teamfarbe. */
	let { name, color }: { name: string; color: string } = $props();
</script>

<div style="--c: {color}"><b>{name}</b> hat gebuzzert</div>

<style>
	div {
		padding: 0.35em 1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
		font-size: var(--buzzed, clamp(1rem, 5cqmin, 2.4rem));
		line-height: 1.2;
		animation: pop 0.25s cubic-bezier(0.2, 1.6, 0.4, 1);
	}
	@keyframes pop {
		from {
			transform: scale(0.7);
			opacity: 0;
		}
	}
</style>
