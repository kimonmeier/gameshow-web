import type { Location } from 'gameshow-sdk/settings';

const EARTH_KM = 6371;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

/** Kürzeste Strecke über die Erdoberfläche. */
export function distanceKm(a: Location, b: Location): number {
	const h =
		Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
		Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
	return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Mitte auf der Kugel. Stimmt damit auch über die Datumsgrenze hinweg. */
export function middle(points: Location[]): Location {
	let [x, y, z] = [0, 0, 0];
	for (const { lat, lng } of points) {
		x += Math.cos(rad(lat)) * Math.cos(rad(lng));
		y += Math.cos(rad(lat)) * Math.sin(rad(lng));
		z += Math.sin(rad(lat));
	}
	return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lng: deg(Math.atan2(y, x)) };
}
