import { playtest } from 'gameshow-server/testing';
import { describe, expect, it } from 'vitest';
import { distanceKm, middle } from './geo';
import game from './server';
import places from './server/places.json';

const paris = places[0].location;
const near = { lat: 48, lng: 3 };
const far = { lat: 40, lng: 20 };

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
		expect(table.stage().open).toBe(true);
		table.send(table.b, 'LOCK');
		expect(table.stage()).toMatchObject({ open: false, winner: table.violett });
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

	it('wartet nicht auf Ausgefallene', () => {
		const table = playtest(game);
		table.gm('NEXT');
		table.send(table.a, 'PLACE', near);
		table.send(table.a, 'LOCK');
		table.drop(table.b);
		expect(table.stage().open).toBe(false);
	});

	it('ist bei drei Punkten entschieden', () => {
		const table = playtest(game);
		for (let i = 0; i < 3; i++) {
			table.gm('NEXT');
			table.send(table.a, 'PLACE', near);
			table.advance(20_000);
		}
		expect(table.over()).toEqual({ winner: table.violett });
	});

	it('wiederholt eine Runde ohne deren Punkte und mit neuer Frage', () => {
		const table = playtest(game);
		table.gm('NEXT');
		const { question } = table.stage();
		table.send(table.a, 'PLACE', near);
		table.advance(20_000);
		expect(table.points()).toEqual([1, 0]);
		table.show.desk({ do: 'repeatRound' });
		expect(table.points()).toEqual([0, 0]);
		expect(table.stage().open).toBe(true);
		expect(table.stage().question).not.toBe(question);
	});
});
