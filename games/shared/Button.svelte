<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		kind = 'plain',
		disabled = false,
		onclick,
		children,
	}: {
		kind?: 'plain' | 'main' | 'good' | 'bad';
		disabled?: boolean;
		onclick: () => void;
		children: Snippet;
	} = $props();
</script>

<button type="button" class={kind} {disabled} {onclick}>{@render children()}</button>

<style>
	button {
		padding: 0.7rem 1.2rem;
		border: 0;
		border-radius: 0.75rem;
		background: #2d2745;
		color: #ece9f7;
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		filter: brightness(1.15);
	}
	button:focus-visible {
		outline: 3px solid #fcd34d;
		outline-offset: 2px;
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.main {
		background: #a855f7;
		color: #fff;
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
