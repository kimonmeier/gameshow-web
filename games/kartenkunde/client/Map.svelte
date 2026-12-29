<script lang="ts">
	import type { Location } from 'gameshow-sdk/client';
	import L from 'leaflet';
	import css from 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import { EUROPE } from '../geo';
	import type { Look, Step } from '../server';
	import land from './land.json';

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
		step,
		look,
		onpick,
	}: {
		pins: Pin[];
		lines?: { from: Location; to: Location; color: string }[];
		step: Step;
		look: Look;
		onpick?: (at: Location) => void;
	} = $props();

	let element: HTMLElement;
	let map: L.Map | undefined = $state.raw();
	const layer = L.layerGroup();

	const [south, west, north, east] = EUROPE;
	const europe = L.latLngBounds([south, west], [north, east]);

	/** Immer derselbe Ausschnitt. Niemand kann ihn verschieben oder zoomen. */
	function fit(target: L.Map) {
		target.invalidateSize();
		const { x, y } = target.getSize();
		if (!x || !y) return;
		target.fitBounds(europe, { animate: false });
	}

	/** Küsten von Natural Earth (gemeinfrei), je Umriss abwechselnd Länge und Breite. */
	const coasts = () =>
		land.map((outline) => {
			const numbers = outline.split(' ').map(Number);
			return Array.from({ length: numbers.length / 2 }, (_, i) =>
				L.latLng(numbers[2 * i + 1], numbers[2 * i]),
			);
		});

	onMount(() => {
		const created = L.map(element, {
			zoomSnap: 0,
			zoomControl: false,
			attributionControl: false,
			dragging: false,
			scrollWheelZoom: false,
			doubleClickZoom: false,
			boxZoom: false,
			keyboard: false,
			touchZoom: false,
		});
		fit(created);
		layer.addTo(created);
		created.on('click', ({ latlng }) => {
			const { lat, lng } = latlng.wrap();
			onpick?.({ lat, lng });
		});
		const observer = new ResizeObserver(() => fit(created));
		observer.observe(element);
		map = created;

		return () => {
			observer.disconnect();
			created.remove();
		};
	});

	// Beide Karten kommen ohne Grenzen und Namen aus.
	$effect(() => {
		if (!map) return;
		const ground =
			look === 'plain'
				? L.polygon(coasts(), {
						stroke: false,
						fillColor: '#82ab75',
						fillOpacity: 1,
						interactive: false,
						// Unter den Linien, und auch neben dem Ausschnitt schon gezeichnet.
						pane: 'tilePane',
						renderer: L.svg({ pane: 'tilePane', padding: 0.5 }),
					})
				: L.tileLayer(
						'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
						{ maxZoom: 16, noWrap: true },
					);
		ground.addTo(map);
		return () => void ground.remove();
	});

	// Zur Lösung nah heran, sonst bei jedem Schritt zurück zu ganz Europa.
	const focus = $derived(step === 'distances' ? 'answer' : step);
	let before: Step = 'idle';
	$effect(() => {
		if (!map || focus === before) return;
		before = focus;
		if (focus === 'answer') {
			const bounds = L.latLngBounds(pins.map(({ at }) => L.latLng(at.lat, at.lng)));
			map.flyToBounds(bounds, {
				// Links liegt die Tabelle, oben die Kamera des Gamemasters.
				paddingTopLeft: [Math.min(220, element.clientWidth * 0.25), element.clientHeight * 0.36],
				paddingBottomRight: [60, 40],
				maxZoom: 6,
				duration: 1.2,
			});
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
<div class={['map', look, onpick && 'active']}><div class="canvas" bind:this={element}></div></div>

<style>
	.map,
	.canvas {
		width: 100%;
		height: 100%;
		border-radius: 0 0 1.1rem 1.1rem;
		background: #0b1524;
	}
	.plain .canvas {
		background: radial-gradient(ellipse at 45% 100%, #35206b, #101a45 45%, #070b26);
	}
	.active .canvas {
		cursor: crosshair;
	}
	.satellite :global(.leaflet-tile-pane) {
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
