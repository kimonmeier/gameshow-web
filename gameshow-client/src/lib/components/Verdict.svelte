<script lang="ts">
	import { session } from '../session.svelte';

	/** Richtig oder falsch: ein leichter, durchsichtiger Rand um das ganze Bild. */
	const verdict = $derived(session.verdict);
	const known = session.verdict;
</script>

{#key verdict}
	{#if verdict && verdict !== known}
		<div class={['verdict', verdict.right ? 'right' : 'wrong']}></div>
	{/if}
{/key}

<style>
	.verdict {
		position: absolute;
		inset: 0;
		z-index: 3;
		border: 0.55rem solid color-mix(in srgb, var(--c) 45%, transparent);
		border-radius: 1.1rem;
		box-shadow: inset 0 0 6rem color-mix(in srgb, var(--c) 26%, transparent);
		opacity: 0;
		pointer-events: none;
		animation: glow 3.2s ease-in-out;
	}
	.right {
		--c: var(--good);
	}
	.wrong {
		--c: var(--bad);
	}
	@keyframes glow {
		12%,
		70% {
			opacity: 1;
		}
		24% {
			opacity: 0.55;
		}
	}
</style>
