<script lang="ts">
	import { leafletMarkers, setLeafletContext } from './LeafletStore';
	import L, { type LatLngExpression } from 'leaflet';
	import { createEventDispatcher, onMount } from 'svelte';
	import LeafletMarker from './LeafletMarker.svelte';

	const dispatch = createEventDispatcher<{ click: LatLngExpression }>();

	let className: string = '';
	export let center: LatLngExpression;
	export let zoom: number;

	export { className as class };

	let mapContainer: HTMLElement;

	const map = L.map(L.DomUtil.create('div', `w-full h-full ${className}`), {
		center,
		zoom,
		zoomControl: false,
		attributionControl: false
	});
	setLeafletContext(map);

	onMount(() => {
		L.tileLayer(
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
			{
				minZoom: 1,
				maxZoom: 16,
				updateWhenZooming: true,
				updateWhenIdle: true
			}
		).addTo(map);

		map.touchZoom.disable();
		map.doubleClickZoom.disable();
		map.scrollWheelZoom.disable();
		map.boxZoom.disable();
		map.keyboard.disable();
		map.dragging.disable();

		mapContainer.append(map.getContainer());
		map.getContainer().style.width = '100%';
		map.getContainer().style.height = '100%';
		map.invalidateSize();

		// Leaflet caches the pixel size it was given. Whenever the stage resizes
		// the map must be told, or it renders into stale (often zero) dimensions.
		const observer = new ResizeObserver(() => map.invalidateSize());
		observer.observe(mapContainer);

		map.addEventListener('click', (e) => {
			dispatch('click', e.latlng);
		});

		return () => {
			observer.disconnect();
			map.remove();
		};
	});
</script>

<!-- Must carry its own size: the Leaflet container inside is height:100%, so a
     wrapper without a height collapses the whole map to zero. -->
<div class="h-full w-full {className}" bind:this={mapContainer}>
	{#each $leafletMarkers as marker (marker.id)}
		<LeafletMarker icon={marker.icon} location={marker.location} />
	{/each}
</div>
