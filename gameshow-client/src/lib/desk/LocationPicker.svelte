<script lang="ts">
	import type { Bounds, Location } from 'gameshow-sdk/settings';
	import L from 'leaflet';
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';

	let {
		value,
		bounds,
		onchange,
	}: { value: Location | null; bounds?: Bounds; onchange: (value: Location) => void } = $props();
	let element: HTMLElement;
	let map = $state.raw<L.Map>();
	let marker: L.CircleMarker | undefined;

	onMount(() => {
		const created = L.map(element, { attributionControl: false }).setView(
			value ? [value.lat, value.lng] : [25, 10],
			value ? 5 : 1,
		);
		if (bounds) {
			const [south, west, north, east] = bounds;
			const area = L.latLngBounds([south, west], [north, east]);
			created.setMaxBounds(area.pad(0.2));
			if (!value) created.fitBounds(area);
		}
		L.tileLayer(
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
			{ maxZoom: 17 },
		).addTo(created);
		created.on('click', ({ latlng }) => {
			const { lat, lng } = latlng.wrap();
			onchange({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
		});
		map = created;
		return () => created.remove();
	});
	$effect(() => {
		marker?.remove();
		if (map && value) {
			marker = L.circleMarker(value, { color: '#fcd34d', radius: 8, fillOpacity: 0.6 }).addTo(map);
		}
	});
	const set = (key: 'lat' | 'lng', text: string) =>
		onchange({ ...(value ?? { lat: 0, lng: 0 }), [key]: Number(text) });
</script>

<div class="map" bind:this={element}></div>
<div class="pair">
	<label>
		Breite
		<input
			type="number"
			step="0.0001"
			min="-90"
			max="90"
			value={value?.lat ?? ''}
			onchange={(e) => set('lat', e.currentTarget.value)}
		/>
	</label>
	<label>
		Länge
		<input
			type="number"
			step="0.0001"
			min="-180"
			max="180"
			value={value?.lng ?? ''}
			onchange={(e) => set('lng', e.currentTarget.value)}
		/>
	</label>
</div>

<style>
	.map {
		z-index: 0;
		height: 16rem;
		border-radius: 0.8rem;
		background: #0b1524;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
	}
</style>
