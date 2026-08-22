<script lang="ts">
	import { DivIcon, latLng, type LatLngExpression } from 'leaflet';
	import { controls } from '$lib/stores/gamemaster/PlayerStore';
	import { currentPlayerId } from '$lib/stores/CredentialStore';
	import LeafletMap from '$components/map/LeafletMap.svelte';
	import { kartenkunde } from './manager';
	import { isRoundOpen, playersLockedIn, roundResult } from './stores';
	import Icon from '@iconify/svelte';
	import { leafletMarkers } from '$components/map/LeafletStore';

	$: hasControl = $controls.find((x) => x == $currentPlayerId) != null;
	$: hasLockedIn = $playersLockedIn.find((x) => x == $currentPlayerId) != null;
	$: canGuess = hasControl && $isRoundOpen && !hasLockedIn;

	function onMapClick(event: CustomEvent<LatLngExpression>) {
		if (!canGuess) {
			return;
		}
		leafletMarkers.clearMarker();

		const { lat, lng } = latLng(event.detail);

		leafletMarkers.addMarker(latLng(event.detail));
		kartenkunde().placeGuess({ lat, lng });
	}
</script>

<div class="relative h-full w-full overflow-hidden rounded-box">
	<LeafletMap center={[50, 20]} zoom={5} on:click={onMapClick} />

	{#if canGuess}
		<div
			class="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-2 rounded-badge bg-base-100/85 px-3 py-1.5 font-sans text-xs font-semibold text-primary backdrop-blur-sm"
		>
			<Icon icon="mdi:cursor-default-click-outline" width="15" />
			Tippe auf die Karte
		</div>
	{/if}

	{#if $roundResult}
		<div
			class="pointer-events-none absolute bottom-3 left-1/2 z-[500] flex -translate-x-1/2 items-center gap-2 rounded-badge bg-base-100/85 px-4 py-2 font-sans text-sm backdrop-blur-sm"
		>
			<Icon icon="mdi:map-marker-check" width="17" class="text-success" />
			<span class="readout">
				{$roundResult.correctLocation.lat.toFixed(3)}, {$roundResult.correctLocation.lng.toFixed(3)}
			</span>
		</div>
	{/if}
</div>
