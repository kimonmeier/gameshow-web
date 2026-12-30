<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Schild in der Farbe eines Teams, ohne Farbe ein Hinweis in Gelb. */
	let {
		color,
		drums = 0,
		children,
	}: {
		color?: string;
		/** Zittert bei jedem neuen Trommelwirbel. */
		drums?: number;
		children: Snippet;
	} = $props();
</script>

{#key drums}
	<span class={[color ? 'chip' : 'note', drums && 'tense']} style="--c: {color}">
		{@render children()}
	</span>
{/key}

<style>
	span {
		display: inline-block;
		margin: 0 0.3em;
		font-size: calc(var(--u, 0.65rem) * 2.6);
		font-weight: 700;
		white-space: nowrap;
		animation: pop 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.chip {
		padding: 0.25em 1.1em;
		border-radius: 2em;
		background: var(--c);
		color: #0f0d17;
	}
	.note {
		color: #fcd34d;
	}
	/* So lang wie der Trommelwirbel. */
	.tense {
		animation: tense 1.25s ease-in;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@keyframes tense {
		0%,
		20%,
		40%,
		60%,
		80% {
			transform: translateX(-0.25rem) scale(1.02);
		}
		10%,
		30%,
		50%,
		70%,
		90% {
			transform: translateX(0.25rem) scale(1.05);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		span {
			animation: none !important;
		}
	}
</style>
