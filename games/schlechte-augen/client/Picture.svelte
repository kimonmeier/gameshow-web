<script lang="ts">
	import { LEVELS, RATIO } from '../levels';

	/** Zeigt die aktuelle Stufe und blendet weich in die nächste über. */
	let {
		src,
		level,
		stepMs,
		sharp,
	}: { src: string; level: number; stepMs: number; sharp: boolean } = $props();

	const WIDTH = 1000;
	const HEIGHT = WIDTH / RATIO;
	let canvas: HTMLCanvasElement;
	let shown: HTMLImageElement | null = null;
	let shownLevel = 0;
	let frame = 0;
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

	function draw(image: CanvasImageSource, alpha: number, smooth = false) {
		const pen = canvas.getContext('2d')!;
		pen.globalAlpha = alpha;
		pen.imageSmoothingEnabled = smooth;
		pen.drawImage(image, 0, 0, WIDTH, HEIGHT);
	}
	/** Das scharfe Bild auf so viele Pixel verkleinert. */
	function coarse(image: HTMLImageElement, width: number) {
		const small = new OffscreenCanvas(width, Math.max(1, Math.round(width / RATIO)));
		const pen = small.getContext('2d')!;
		pen.imageSmoothingQuality = 'high';
		pen.drawImage(image, 0, 0, small.width, small.height);
		return small;
	}
	function run(ms: number, step: (share: number) => void) {
		cancelAnimationFrame(frame);
		const from = performance.now();
		const tick = (now: number) => {
			const share = calm ? 1 : Math.min(Math.max((now - from) / ms, 0), 1);
			step(share);
			if (share < 1) frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
	}

	$effect(() => {
		const image = new Image();
		const target = level;
		const last = sharp;
		let gone = false;
		image.src = src;
		image.decode().then(
			() => {
				if (gone) return;
				const before = shown;
				const start = shownLevel;
				shown = image;
				shownLevel = target;
				if (last && before) {
					// Schnelldurchlauf durch alle Stufen, die noch gefehlt haben.
					const steps = LEVELS.slice(start + 1, -1);
					const views = steps.map((width) => coarse(image, width));
					run(1100, (share) => {
						const at = Math.floor(share * share * views.length);
						if (at < views.length) draw(views[at], 1);
						else draw(image, 1, true);
					});
				} else {
					const old = before && target > start ? before : null;
					// Kurz vor der nächsten Stufe ist die Blende fertig, so bleibt nichts stehen.
					run(old ? stepMs * 0.95 : 250, (share) => {
						if (old) draw(old, 1);
						draw(image, old ? share : 1);
					});
				}
			},
			// Lädt eine Stufe nicht, bleibt die letzte stehen.
			() => {},
		);
		return () => (gone = true);
	});
	$effect(() => () => cancelAnimationFrame(frame));
</script>

<canvas bind:this={canvas} width={WIDTH} height={HEIGHT} class={[sharp && 'sharp']}></canvas>

<style>
	canvas {
		display: block;
		height: calc(var(--u) * 38);
		border-radius: calc(var(--u) * 1.2);
		box-shadow: 0 0 0 calc(var(--u) * 0.4) #fff2;
		animation: open 0.6s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.sharp {
		animation: land 0.6s 1s cubic-bezier(0.3, 1.6, 0.5, 1);
	}
	@keyframes open {
		from {
			opacity: 0;
			transform: scale(0.7);
		}
	}
	@keyframes land {
		40% {
			transform: scale(1.04);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		canvas {
			animation: none;
		}
	}
</style>
