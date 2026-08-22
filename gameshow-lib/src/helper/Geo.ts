import type { GeoLocation } from '../models/GeoLocation';

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance between two points, in kilometres.
 *
 * Lives here rather than on the client because the server has to score the
 * round: Leaflet's LatLng.distanceTo is unavailable server-side, and guesses
 * sent over the wire are plain objects with no methods on them.
 */
export function distanceInKm(from: GeoLocation, to: GeoLocation): number {
	const dLat = toRadians(to.lat - from.lat);
	const dLng = toRadians(to.lng - from.lng);

	const a =
		Math.sin(dLat / 2) * Math.sin(dLat / 2) +
		Math.cos(toRadians(from.lat)) *
			Math.cos(toRadians(to.lat)) *
			Math.sin(dLng / 2) *
			Math.sin(dLng / 2);

	return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
