import { playtest } from 'gameshow-server/testing';
import { readSettings } from 'gameshow-sdk/settings';
import { describe, expect, it } from 'vitest';
import { EUROPE, distanceKm, middle } from './geo';
import game from './server';
import places from './server/places.json';

const paris = places[0].location;
const near = { lat: 48, lng: 3 };
const far = { lat: 40, lng: 20 };

/** Der Gamemaster zeigt nach der Runde alles der Reihe nach. */
function reveal(table: ReturnType<typeof playtest>) {
	table.gm('SHOW', table.violett);
	table.gm('SHOW', table.cyan);
	table.gm('ANSWER');
	table.gm('DISTANCES');
}

describe('Entfernung und Mitte', () => {
	it('misst über die Erdoberfläche', () => {
		// Zürich bis New York, rund 6300 km Luftlinie.
		const km = distanceKm({ lat: 47.37, lng: 8.54 }, { lat: 40.71, lng: -74.01 });
		expect(km).toBeGreaterThan(6_250);
		expect(km).toBeLessThan(6_380);
	});
	it('findet die Mitte auch über die Datumsgrenze', () => {
		const { lng } = middle([
			{ lat: 0, lng: 170 },
			{ lat: 0, lng: -170 },
		]);
		expect(Math.abs(lng)).toBeCloseTo(180);
	});
});

describe('Kartenkunde', () => {
	it('gibt dem näheren Marker den Punkt, sobald alle festgelegt haben', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		table.send(table.b, 'PLACE', far);
		table.send(table.a, 'LOCK');
		expect(table.stage().step).toBe('search');
		table.send(table.b, 'LOCK');
		expect(table.stage()).toMatchObject({ step: 'closed', winner: null });
		expect(table.points()).toEqual([0, 0]);
		reveal(table);
		expect(table.stage()).toMatchObject({ step: 'distances', winner: table.violett });
		expect(table.stage().results[0].point).toEqual(near);
		expect(table.points()).toEqual([1, 0]);
	});

	it('rechnet im Team mit der Mitte beider Marker', () => {
		const table = playtest(game, { size: 2 });
		table.gm('NEXT');
		// Beide je rund 5 Grad daneben, die Mitte trifft fast.
		table.send(table.a, 'PLACE', { lat: paris.lat, lng: paris.lng - 5 });
		table.send(table.c, 'PLACE', { lat: paris.lat, lng: paris.lng + 5 });
		table.send(table.b, 'PLACE', { lat: paris.lat, lng: paris.lng + 2 });
		table.send(table.d, 'PLACE', { lat: paris.lat, lng: paris.lng + 2 });
		table.advance(20_000);
		reveal(table);
		const [violett, cyan] = table.stage().results;
		expect(violett.km).toBeLessThan(20);
		expect(cyan.km).toBeGreaterThan(100);
		expect(table.points()).toEqual([1, 0]);
	});

	it('nimmt auf Wunsch den näheren Marker', () => {
		const table = playtest(game, { size: 2, settings: { rating: 'nearest' } });
		table.gm('NEXT');
		table.send(table.a, 'PLACE', far);
		table.send(table.c, 'PLACE', paris);
		table.advance(20_000);
		reveal(table);
		expect(table.stage().results[0].km).toBe(0);
	});

	it('zeigt Marker nur dem Partner und die Lösung nur dem Gamemaster', () => {
		const table = playtest(game, { size: 2 });
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		expect(table.player(table.c).markers).toHaveLength(1);
		for (const view of [table.player(table.b), table.player(table.d), table.stage()]) {
			expect(view.markers).toEqual([]);
		}
		expect(table.leaked('stage', 'players')).not.toContain(String(paris.lat));
		expect(table.master().answer).toEqual(paris);
	});

	it('zeigt Marker, Lösung und Distanzen nur einzeln', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		table.send(table.b, 'PLACE', far);
		table.advance(20_000);
		const seen = () => {
			const { markers, answer, results } = table.stage();
			return [markers.length, !!answer, !!results];
		};
		expect(seen()).toEqual([0, false, false]);
		// Der eigene Marker bleibt sichtbar, der des Gegners nicht.
		expect(table.player(table.a).markers).toEqual([{ player: table.a, at: near }]);
		expect(table.master().results).toHaveLength(2);

		table.gm('SHOW', table.cyan);
		expect(table.stage().markers).toEqual([{ player: table.b, at: far }]);
		table.gm('ANSWER');
		expect(seen()).toEqual([1, false, false]);
		table.gm('SHOW', table.violett);
		table.gm('DISTANCES');
		expect(seen()).toEqual([2, false, false]);
		table.gm('ANSWER');
		expect(seen()).toEqual([2, true, false]);
		expect(table.points()).toEqual([0, 0]);
		table.gm('NEXT');
		expect(seen()).toEqual([2, true, false]);
		table.gm('DISTANCES');
		expect(seen()).toEqual([2, true, true]);
		expect(table.points()).toEqual([1, 0]);
	});

	it('verschiebt einen festgelegten Marker nicht mehr', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		table.send(table.a, 'LOCK');
		table.send(table.a, 'PLACE', far);
		expect(table.player(table.a).markers[0].at).toEqual(near);
	});

	it('nimmt nur Koordinaten auf der Erde', () => {
		const table = playtest(game);
		table.gm('NEXT');
		for (const bad of [{ lat: 200, lng: 0 }, { lat: 'x', lng: 0 }, null, { lat: NaN, lng: 1 }]) {
			table.send(table.a, 'PLACE', bad);
		}
		expect(table.player(table.a).markers).toEqual([]);
	});

	it('hat nur Orte in Europa und meldet andere', () => {
		expect(readSettings(game.settings, {}).problems).toEqual([]);
		const newYork = { question: 'Wo liegt New York?', location: { lat: 40.7, lng: -74 } };
		expect(readSettings(game.settings, { places: [newYork] }).problems).toEqual([
			'Orte 1, Ort: liegt ausserhalb der Karte',
		]);
	});

	it('zeigt einen Ausschnitt in 16:9, einfarbig oder als Satellitenbild', () => {
		const [south, west, north, east] = EUROPE;
		const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
		const height = ((mercator(north) - mercator(south)) * 180) / Math.PI;
		expect((east - west) / height).toBeCloseTo(16 / 9, 2);
		expect(playtest(game).stage().map).toBe('plain');
		expect(playtest(game, { settings: { map: 'satellite' } }).stage().map).toBe('satellite');
	});

	it('wartet nicht auf Ausgefallene', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		table.send(table.a, 'LOCK');
		table.drop(table.b);
		expect(table.stage().step).toBe('closed');
	});

	it('ist bei drei Punkten entschieden', () => {
		const table = playtest(game);
		for (let i = 0; i < 3; i++) {
			table.gm('NEXT');
			table.send(table.a, 'PLACE', near);
			table.advance(20_000);
			reveal(table);
		}
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('wiederholt eine Runde ohne deren Punkte und mit neuer Frage', () => {
		const table = playtest(game);
		table.gm('NEXT');
		const { question } = table.stage();
		table.send(table.a, 'PLACE', near);
		table.advance(20_000);
		reveal(table);
		expect(table.points()).toEqual([1, 0]);
		table.show.desk({ do: 'repeatRound' });
		expect(table.points()).toEqual([0, 0]);
		expect(table.stage().step).toBe('search');
		expect(table.stage().question).not.toBe(question);
	});
});
