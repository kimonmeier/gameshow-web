<script lang="ts">
	import { onDestroy } from 'svelte';
	import { getLeafletContext } from './LeafletStore';
	import L, { marker, Polyline, type DivIcon, type Icon, type LatLngExpression } from 'leaflet';

	export let location: LatLngExpression;
	export let icon: Icon | DivIcon | undefined = undefined;
	export let lineTo: LatLngExpression | undefined = undefined;

	const map = getLeafletContext();

	const mapMarker = marker(location, icon == undefined ? undefined : { icon }).addTo(map);
	let lineToLine: Polyline;

	// Keep the live marker in step with its props. Without this a marker whose
	// position changes - a player dragging their guess around - would stay
	// frozen where it was first drawn.
	$: mapMarker.setLatLng(location);
	$: if (icon != undefined) {
		mapMarker.setIcon(icon);
	}
	$: if (lineTo != undefined) {
		lineToLine = L.polyline([location, lineTo]).addTo(map);
	}

	onDestroy(() => {
		map.removeLayer(mapMarker);
		if (lineToLine) {
			map.removeLayer(lineToLine);
		}
	});
</script>
