<script lang="ts">
	/** Eine Flagge im Wind. Links hängt sie am Mast, nach rechts schwingt sie stärker. */
	let { src }: { src: string } = $props();
	let canvas: HTMLCanvasElement;
	let ready = $state(false);

	/** Breite einer gezeichneten Spalte in Bildpunkten. Schmal genug, dass keine Stufen zu sehen sind. */
	const COLUMN = 2;
	/** Anteil der Höhe, um den der Stoff höchstens ausschlägt. */
	const SWING = 0.028;

	$effect(() => {
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const cloth = document.createElement('canvas');
		const image = new Image();
		let frame = 0;

		function size() {
			const scale = Math.min(devicePixelRatio, 2);
			canvas.width = Math.round(canvas.clientWidth * scale);
			canvas.height = Math.round(canvas.clientHeight * scale);
			// Einmal in der richtigen Grösse zeichnen, sonst rechnet der Browser das SVG jedes Mal neu.
			cloth.width = canvas.width;
			cloth.height = Math.round(canvas.height * (1 - 2 * SWING));
			if (cloth.width && cloth.height && image.complete)
				cloth.getContext('2d')!.drawImage(image, 0, 0, cloth.width, cloth.height);
		}
		function draw(now: number) {
			const pen = canvas.getContext('2d')!;
			const { width, height } = cloth;
			pen.clearRect(0, 0, canvas.width, canvas.height);
			for (let x = 0; x < width; x += COLUMN) {
				const at = x / width;
				const phase = at * 7 - now / 420;
				const lift = Math.sin(phase) * SWING * canvas.height * (0.25 + 0.75 * at);
				const y = SWING * canvas.height + lift;
				pen.drawImage(cloth, x, 0, COLUMN, height, x, y, COLUMN, height);
				// Wo der Stoff wegkippt, liegt ein Schatten.
				pen.fillStyle = `rgb(0 0 0 / ${(0.09 + 0.09 * Math.cos(phase)) * (0.3 + 0.7 * at)})`;
				pen.fillRect(x, y, COLUMN, height);
			}
			if (!still) frame = requestAnimationFrame(draw);
		}

		const resize = new ResizeObserver(() => {
			size();
			if (still && ready) draw(0);
		});
		image.onload = () => {
			ready = true;
			size();
			draw(0);
			resize.observe(canvas);
		};
		image.src = src;
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			image.onload = null;
		};
	});
</script>

<canvas bind:this={canvas} class={[ready && 'ready']}></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		opacity: 0;
		filter: drop-shadow(0 0.8rem 1.6rem #000a);
	}
	.ready {
		opacity: 1;
		animation: unfurl 0.8s cubic-bezier(0.2, 1, 0.3, 1);
	}
	@keyframes unfurl {
		from {
			clip-path: inset(-10% 100% -10% 0);
			transform: scale(0.9);
		}
		to {
			clip-path: inset(-10% 0 -10% 0);
		}
	}
</style>
