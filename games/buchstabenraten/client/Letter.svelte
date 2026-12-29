<script lang="ts">
	/** Ein getippter Buchstabe. Beim schnellen Durchlauf rattern vorher andere durch. */
	let { char, scramble, last }: { char: string; scramble: boolean; last: boolean } = $props();

	const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
	const random = () => {
		const other = ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
		return char === char.toLowerCase() ? other : other.toUpperCase();
	};
	// Nur beim Erscheinen, darum genügt der Anfangswert.
	// svelte-ignore state_referenced_locally
	let turns = $state(scramble ? 3 : 0);
	const shown = $derived(turns > 0 ? random() : char);

	$effect(() => {
		if (turns === 0) return;
		const timer = setTimeout(() => (turns -= 1), 45);
		return () => clearTimeout(timer);
	});
</script>

<span class={['letter', turns > 0 && 'rolling']}>{shown}</span>{#if last}<i class="caret"></i>{/if}

<style>
	.letter {
		display: inline-block;
		white-space: pre;
		animation: strike 0.2s cubic-bezier(0.2, 1.7, 0.4, 1);
	}
	.rolling {
		color: #b9aee0;
	}
	/* Bleibt beim zuletzt getippten Buchstaben stehen. */
	.caret {
		display: inline-block;
		width: 0.07em;
		height: 0.85em;
		margin: 0 -0.02em 0 0.03em;
		border-radius: 0.04em;
		background: #fcd34d;
		vertical-align: -0.08em;
		animation: blink 0.9s steps(1) infinite;
	}
	/* Der Platz geht auf, dann schlägt die Type an. */
	@keyframes strike {
		from {
			max-width: 0;
			opacity: 0;
			transform: translateY(-0.18em) scale(1.35);
		}
		40% {
			opacity: 1;
		}
		to {
			max-width: 1.2em;
		}
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
</style>
