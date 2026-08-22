import type { LeafletMarker } from './LeafletMarker.model';
import { DivIcon, Icon, Map, type LatLngExpression } from 'leaflet';
import { getContext, hasContext, setContext } from 'svelte';
import { writable, type Readable } from 'svelte/store';

const leafletMapKey = 'leafletMapInstance';

/** A marker to place, before the store assigns it an id. */
export type LeafletMarkerInput = {
	/** Supply a stable id to update a marker in place instead of recreating it. */
	id?: string;
	icon?: Icon | DivIcon;
	lineTo?: LatLngExpression;
	location: LatLngExpression;
};

export interface LeafletMarkerStore extends Readable<LeafletMarker[]> {
	addMarkerWithIcon: (icon: Icon | DivIcon, location: LatLngExpression) => string;
	addMarker: (location: LatLngExpression) => string;
	removeMarker: (id: string) => void;
	clearMarker: () => void;
	/**
	 * Replaces every marker in one go.
	 *
	 * Callers that derive their markers from game state use this: passing
	 * stable ids lets a marker move rather than being torn down and rebuilt,
	 * which would make it blink on every update.
	 */
	setMarkers: (markers: LeafletMarkerInput[]) => void;
}

function createLeafletMarkerStore(): LeafletMarkerStore {
	const { set, update, subscribe } = writable<LeafletMarker[]>([]);

	function append(entry: LeafletMarkerInput): string {
		const id = entry.id ?? crypto.randomUUID();

		update((markers) => [
			...markers.filter((marker) => marker.id !== id),
			{ id, icon: entry.icon, location: entry.location, lineTo: entry.lineTo },
		]);

		return id;
	}

	return {
		subscribe,
		addMarkerWithIcon: (icon, location) => append({ icon, location }),
		addMarker: (location) => append({ location }),
		removeMarker: (id: string) => update((markers) => markers.filter((z) => z.id != id)),
		clearMarker: () => set([]),
		setMarkers: (markers) =>
			set(
				markers.map((entry) => ({
					id: entry.id ?? crypto.randomUUID(),
					icon: entry.icon,
					location: entry.location,
				})),
			),
	};
}

export const leafletMarkers = createLeafletMarkerStore();

export function getLeafletContext(): Map {
	if (!hasLeafletContext()) {
		throw new Error('No Context found');
	}

	return getContext<Map>(leafletMapKey);
}

export function hasLeafletContext(): boolean {
	return hasContext(leafletMapKey);
}

export function setLeafletContext(map: Map): void {
	setContext(leafletMapKey, map);
}
