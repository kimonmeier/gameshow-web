<script lang="ts">
	import type { Location } from 'gameshow-sdk/client';
	import L from 'leaflet';
	import css from 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';

	export interface Pin {
		id: string;
		at: Location;
		color: string;
		label: string;
		kind: 'marker' | 'middle' | 'answer';
	}

	let {
		pins,
		lines = [],
		onpick,
	}: {
		pins: Pin[];
		lines?: { from: Location; to: Location; color: string }[];
		onpick?: (at: Location) => void;
	} = $props();

	let element: HTMLElement;
	let map: L.Map | undefined = $state.raw();
	const layer = L.layerGroup();

	/** Die ganze bewohnte Welt, damit kein Ort ausserhalb liegt. */
	function fit(target: L.Map) {
		target.invalidateSize();
		const { x, y } = target.getSize();
		if (!x || !y) return;
		// 130 Punkte hoch ist bei Zoom 0 der Streifen von 74° Nord bis 57° Süd.
		const zoom = Math.log2(Math.min(x / 256, y / 130));
		target.setMinZoom(zoom);
		target.setView([20.6, 0], zoom, { animate: false });
	}

	onMount(() => {
		const created = L.map(element, {
			zoomSnap: 0,
			zoomControl: false,
			attributionControl: false,
			wheelPxPerZoomLevel: 120,
			maxBounds: [
				[-85, -200],
				[85, 200],
			],
			doubleClickZoom: false,
			boxZoom: false,
			keyboard: false,
			touchZoom: false,
		});
		// Satellitenbild ohne Grenzen und Namen.
		L.tileLayer(
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
			{
				maxZoom: 16,
				noWrap: true,
				bounds: [
					[-85.05, -180],
					[85.05, 180],
				],
			},
		).addTo(created);
		layer.addTo(created);
		fit(created);
		created.on('click', ({ latlng }) => {
			const { lat, lng } = latlng.wrap();
			onpick?.({ lat: Math.max(-85, Math.min(85, lat)), lng });
		});
		const observer = new ResizeObserver(() => fit(created));
		observer.observe(element);
		map = created;

		return () => {
			observer.disconnect();
			created.remove();
		};
	});

	// Zur Auflösung nah heran, bei der nächsten Frage zurück zur ganzen Welt.
	const solved = $derived(pins.some(({ kind }) => kind === 'answer'));
	let near = false;
	$effect(() => {
		if (!map || solved === near) return;
		near = solved;
		if (solved) {
			const bounds = L.latLngBounds(pins.map(({ at }) => L.latLng(at.lat, at.lng)));
			map.flyToBounds(bounds, { padding: [70, 60], maxZoom: 6, duration: 1.2 });
		} else fit(map);
	});

	$effect(() => {
		if (!map) return;
		layer.clearLayers();

		for (const { from, to, color } of lines) {
			L.polyline([from, to], { color, weight: 3, dashArray: '6 8', interactive: false }).addTo(
				layer,
			);
		}
		for (const { at, color, label, kind } of pins) {
			const badge = document.createElement('div');
			badge.className = `pin ${kind}`;
			badge.style.setProperty('--c', color);
			const text = document.createElement('span');
			text.textContent = label;
			badge.append(text);
			L.marker(at, {
				icon: L.divIcon({ className: '', iconSize: [0, 0], html: badge }),
				interactive: false,
				zIndexOffset: kind === 'answer' ? 1000 : 0,
			}).addTo(layer);
		}
	});
</script>

<!-- Nicht im Kopf der Seite: Das Spiel läuft in einem eigenen Schattenbaum. -->
{@html `<style>${css.replace(/url\([^)]*\)/g, 'none')}</style>`}

<!-- Leaflet setzt eigene Klassen auf sein Element, darum gehören unsere auf die Hülle. -->
<div class={['map', onpick && 'active']}><div class="canvas" bind:this={element}></div></div>

<style>
	.map,
	.canvas {
		width: 100%;
		height: 100%;
		border-radius: 1.1rem;
		background: #0b1524;
	}
	.active .canvas {
		cursor: crosshair;
	}
	.map :global(.leaflet-tile-pane) {
		filter: saturate(0.9) brightness(0.85);
	}
	.map :global(.pin) {
		position: absolute;
		width: 1.1rem;
		height: 1.1rem;
		transform: translate(-50%, -50%);
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--c);
		box-shadow: 0 2px 8px #000a;
	}
	.map :global(.pin span) {
		position: absolute;
		bottom: 1.35rem;
		left: 50%;
		padding: 0.1rem 0.55rem;
		transform: translateX(-50%);
		border-radius: 1rem;
		background: #0f0d17e6;
		color: #fff;
		font: 650 0.85rem var(--font-ui);
		white-space: nowrap;
	}
	.map :global(.middle) {
		border-radius: 25%;
		rotate: 45deg;
	}
	.map :global(.middle span) {
		rotate: -45deg;
		bottom: 1.1rem;
		left: 1.6rem;
	}
	.map :global(.answer) {
		width: 1.6rem;
		height: 1.6rem;
		border-color: #0f0d17;
	}
	.map :global(.answer span) {
		background: #fcd34d;
		color: #0f0d17;
		bottom: 1.8rem;
	}
</style>
