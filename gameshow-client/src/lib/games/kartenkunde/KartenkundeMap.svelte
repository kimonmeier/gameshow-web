<script lang="ts">
	import { onDestroy } from 'svelte';
	import { latLng, type LatLngExpression } from 'leaflet';
	import { controls, player } from '$lib/stores/gamemaster/PlayerStore';
	import { currentPlayerId } from '$lib/stores/CredentialStore';
	import LeafletMap from '$components/map/LeafletMap.svelte';
	import { leafletMarkers, type LeafletMarkerInput } from '$components/map/LeafletStore';
	import {
		correctAnswerIcon,
		otherGuessIcon,
		ownGuessIcon
	} from '$components/map/markerIcons';
	import { kartenkunde } from './manager';
	import { isRoundOpen, myGuess, playersLockedIn, roundResult } from './stores';
	import { CORRECT_ANSWER_COLOR, colorForPlayerId } from '$lib/models/PlayerColor';
	import Icon from '@iconify/svelte';

	$: hasControl = $controls.find((x) => x == $currentPlayerId) != null;
	$: hasLockedIn = $playersLockedIn.find((x) => x == $currentPlayerId) != null;
	$: canGuess = hasControl && $isRoundOpen && !hasLockedIn;

	function onMapClick(event: CustomEvent<LatLngExpression>) {
		if (!canGuess) {
			return;
		}

		const { lat, lng } = latLng(event.detail);

		kartenkunde().placeGuess({ lat, lng });
	}

	function initials(name: string): string {
		return name.slice(0, 2).toUpperCase();
	}

	/**
	 * Everything that should be on the map right now.
	 *
	 * Before the reveal that is only this client's own guess - the server does
	 * not disclose where anyone else pointed, so there is nothing else to draw.
	 * After the reveal it is every guess in its player's colour, plus the real
	 * location.
	 */
	function buildMarkers(
		own: { lat: number; lng: number } | null,
		result: typeof $roundResult,
		roster: typeof $player,
		selfId: string | undefined
	): LeafletMarkerInput[] {
		const markers: LeafletMarkerInput[] = [];

		if (result) {
			result.guesses.forEach((guess) => {
				const color = colorForPlayerId(roster, guess.playerId).css;
				const name = roster.find((entry) => entry.id === guess.playerId)?.name ?? '??';
				const isSelf = guess.playerId === selfId;

				markers.push({
					// Stable id: the marker moves rather than being rebuilt.
					id: `guess:${guess.playerId}`,
					location: [guess.location.lat, guess.location.lng],
					icon: isSelf ? ownGuessIcon(color) : otherGuessIcon(color, initials(name))
				});
			});

			markers.push({
				id: 'answer',
				location: [result.correctLocation.lat, result.correctLocation.lng],
				icon: correctAnswerIcon(CORRECT_ANSWER_COLOR)
			});

			return markers;
		}

		if (own) {
			markers.push({
				id: `guess:${selfId ?? 'self'}`,
				location: [own.lat, own.lng],
				icon: ownGuessIcon(colorForPlayerId(roster, selfId).css)
			});
		}

		return markers;
	}

	// The marker store owns what is on the map; this just keeps it in step with
	// the game state.
	$: leafletMarkers.setMarkers(buildMarkers($myGuess, $roundResult, $player, $currentPlayerId));

	onDestroy(() => leafletMarkers.clearMarker());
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
		<!-- Legend, so a viewer can read the pins without being told. -->
		<div
			class="pointer-events-none absolute bottom-3 left-1/2 z-[500] flex -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-badge bg-base-100/85 px-4 py-2 font-sans text-xs backdrop-blur-sm"
		>
			{#each $roundResult.guesses as guess (guess.playerId)}
				<span class="flex items-center gap-1.5">
					<span
						class="inline-block h-2.5 w-2.5 rounded-full"
						style="background: {colorForPlayerId($player, guess.playerId).css}"
					/>
					{$player.find((entry) => entry.id === guess.playerId)?.name ?? 'Unbekannt'}
				</span>
			{/each}
			<span class="flex items-center gap-1.5 font-semibold">
				<span
					class="inline-block h-2.5 w-2.5 rounded-full ring-2"
					style="background: transparent; box-shadow: inset 0 0 0 2px {CORRECT_ANSWER_COLOR}; --tw-ring-color: {CORRECT_ANSWER_COLOR}"
				/>
				Lösung
			</span>
		</div>
	{/if}
</div>
