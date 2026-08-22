import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { leafletMarkers } from './LeafletStore';
import { correctAnswerIcon, otherGuessIcon, ownGuessIcon } from './markerIcons';
import type { DivIcon } from 'leaflet';

describe('leaflet marker store', () => {
	beforeEach(() => leafletMarkers.clearMarker());

	it('starts empty', () => {
		expect(get(leafletMarkers)).toEqual([]);
	});

	it('adds a marker and returns its id', () => {
		const id = leafletMarkers.addMarker([50, 20]);

		expect(get(leafletMarkers)).toHaveLength(1);
		expect(get(leafletMarkers)[0].id).toBe(id);
	});

	it('removes a marker by id', () => {
		const id = leafletMarkers.addMarker([50, 20]);
		leafletMarkers.addMarker([10, 10]);

		leafletMarkers.removeMarker(id);

		expect(get(leafletMarkers)).toHaveLength(1);
	});

	it('replaces everything on setMarkers', () => {
		leafletMarkers.addMarker([1, 1]);

		leafletMarkers.setMarkers([
			{ id: 'a', location: [50, 20] },
			{ id: 'b', location: [40, 10] }
		]);

		expect(get(leafletMarkers).map((marker) => marker.id)).toEqual(['a', 'b']);
	});

	it('keeps supplied ids so a marker can move instead of being rebuilt', () => {
		leafletMarkers.setMarkers([{ id: 'guess:me', location: [50, 20] }]);
		leafletMarkers.setMarkers([{ id: 'guess:me', location: [10, 10] }]);

		const markers = get(leafletMarkers);
		expect(markers).toHaveLength(1);
		expect(markers[0].id).toBe('guess:me');
		expect(markers[0].location).toEqual([10, 10]);
	});

	it('generates an id when none is supplied', () => {
		leafletMarkers.setMarkers([{ location: [50, 20] }]);

		expect(get(leafletMarkers)[0].id).toBeTruthy();
	});

	it('clears back to empty', () => {
		leafletMarkers.setMarkers([{ id: 'a', location: [1, 1] }]);

		leafletMarkers.clearMarker();

		expect(get(leafletMarkers)).toEqual([]);
	});
});

describe('marker icons', () => {
	const VIOLET = 'oklch(62.7% 0.233 304)';

	/** DivIcon.options.html is a union including a builder function. */
	function html(icon: DivIcon): string {
		return String(icon.options.html ?? '');
	}

	it('paints the own-guess pin in the given colour', () => {
		expect(html(ownGuessIcon(VIOLET))).toContain(VIOLET);
	});

	it('labels the own guess so a player can find themselves', () => {
		expect(html(ownGuessIcon(VIOLET))).toContain('DU');
	});

	it('distinguishes own and other pins by class', () => {
		expect(ownGuessIcon(VIOLET).options.className).toContain('gs-marker-own');
		expect(otherGuessIcon(VIOLET, 'RA').options.className).toContain('gs-marker-other');
	});

	it('labels another player with their initials', () => {
		expect(html(otherGuessIcon(VIOLET, 'RA'))).toContain('RA');
	});

	it('escapes a name so a player cannot inject markup through it', () => {
		const rendered = html(otherGuessIcon(VIOLET, '<img src=x onerror=alert(1)>'));

		expect(rendered).not.toContain('<img');
		expect(rendered).toContain('&lt;img');
	});

	it('draws the answer as its own marker, not a pin', () => {
		const icon = correctAnswerIcon('oklch(84% 0.17 96)');

		expect(icon.options.className).toContain('gs-marker-correct');
		// A ring, so it never reads as somebody's guess.
		expect(html(icon)).toContain('circle');
	});

	it('anchors pins at their tip and the answer at its centre', () => {
		expect(ownGuessIcon(VIOLET).options.iconAnchor).toEqual([15, 40]);
		expect(correctAnswerIcon('red').options.iconAnchor).toEqual([18, 18]);
	});
});
