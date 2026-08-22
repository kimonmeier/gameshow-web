<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { getLeafletContext } from './LeafletStore';
	import { marker, type DivIcon, type Icon, type LatLngExpression } from 'leaflet';

	export let location: LatLngExpression;
	export let icon: Icon | DivIcon | undefined;

	let map = getLeafletContext();

	const mapMarker = marker(
		location,
		icon == undefined
			? undefined
			: {
					icon: icon
			  }
	).addTo(map);

	onDestroy(() => {
		map.removeLayer(mapMarker);
	});
</script>
