<script lang="ts">
	/** Ein Feld wie eine Spielkarte: vorne verdeckt, hinten ein Stück vom Foto. */
	let { src, at }: { src: string | null; at: number } = $props();
	/** Erst umdrehen, wenn das Bild da ist, sonst wäre die Rückseite leer. */
	let ready = $state(false);
	$effect(() => {
		if (!src) ready = false;
	});
</script>

<div class={['field', ready && 'up']} style="--at: {at}">
	<div class="cover"></div>
	<div class="part">
		{#if src}<img {src} alt="" onload={() => (ready = true)} />{/if}
	</div>
</div>

<style>
	.field {
		position: relative;
		transform-style: preserve-3d;
		transition: transform 0.55s cubic-bezier(0.3, 1.35, 0.5, 1);
	}
	.up {
		transform: rotateY(180deg);
	}
	.cover,
	.part {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: var(--round);
		backface-visibility: hidden;
		transition: border-radius 0.5s;
	}
	.cover {
		background: linear-gradient(135deg, #55409a, #262044);
		box-shadow: inset 0 0 0 2px #8a6cd066;
	}
	/* Ein Schimmer wandert über die verdeckten Felder. */
	.cover::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(115deg, transparent 35%, #ffffff26 50%, transparent 65%);
		background-size: 300% 100%;
		animation: shimmer 4.5s linear calc(var(--at) * -0.22s) infinite;
	}
	.part {
		transform: rotateY(180deg);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
	}
	@keyframes shimmer {
		from {
			background-position: 150% 0;
		}
		to {
			background-position: -150% 0;
		}
	}
</style>
