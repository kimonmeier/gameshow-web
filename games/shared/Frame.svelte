<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Rahmen für Spiele mit `tall`: Titel, Spielfeld und Fusszeile zwischen den Kameras.
	 * Schriften rechnen mit `--u`, einem Hundertstel der Breite. Fehlt die Höhe, wird es
	 * kleiner. So passt dasselbe Bild auf die Bühne und in die Vorschau am Pult.
	 */
	let { title, children, footer }: { title: string; children: Snippet; footer?: Snippet } =
		$props();
</script>

<div class="wrap">
	<div class="size">
		<div class="frame">
			{#key title}<h1>{title}</h1>{/key}
			<div class="body">{@render children()}</div>
			<div class="foot">{@render footer?.()}</div>
		</div>
	</div>
</div>

<style>
	.wrap {
		width: 100%;
		height: 100%;
		/* Oben sitzt der Gamemaster, links und rechts die Kandidaten. Am Pult fehlt beides. */
		padding: calc(var(--gm, 0px) + 1.3rem) calc(var(--side, 0px) + 0.8rem) 0.3rem;
	}
	.size {
		container-type: size;
		width: 100%;
		height: 100%;
	}
	.frame {
		--u: min(1cqi, 1.7cqh);
		display: grid;
		grid-template: auto minmax(0, 1fr) calc(var(--u) * 6) / minmax(0, 1fr);
		gap: calc(var(--u) * 1);
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 calc(var(--u) * 4.2) / 1.15 var(--font-show);
		text-wrap: balance;
		animation: drop 0.5s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: center;
		justify-items: center;
		gap: calc(var(--u) * 1.6);
		min-height: 0;
		font-size: calc(var(--u) * 2.2);
	}
	.foot {
		display: grid;
		align-items: center;
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-0.6em);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		h1 {
			animation: none;
		}
	}
</style>
