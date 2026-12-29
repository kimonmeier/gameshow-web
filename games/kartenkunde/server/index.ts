import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import type { Location } from 'gameshow-sdk/settings';
import { z } from 'zod';
import { distanceKm, middle } from '../geo';
import places from './places.json';

interface Place {
	question: string;
	location: Location;
}
interface Settings {
	places: Place[];
	seconds: number;
	toWin: number;
	rating: 'middle' | 'nearest';
}
export interface TeamResult {
	team: TeamId;
	/** Punkt, der zählt: die Mitte oder der nähere Marker. */
	point: Location | null;
	km: number | null;
}
export interface View {
	question: string | null;
	number: number;
	open: boolean;
	markers: { player: PlayerId; at: Location }[];
	locked: PlayerId[];
	/** Mitte des eigenen Teams, solange die Runde läuft. */
	middle: Location | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	answer: Location | null;
	results: TeamResult[] | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		{
			key: 'seconds',
			label: 'Zeit pro Runde',
			type: 'number',
			unit: 's',
			default: 20,
			min: 5,
			max: 180,
		},
		{ key: 'toWin', label: 'Punkte zum Sieg', type: 'number', default: 3, min: 1, max: 20 },
		{
			key: 'rating',
			label: 'Im Team zählt',
			type: 'select',
			default: 'middle',
			options: [
				{ value: 'middle', label: 'die Mitte beider Marker' },
				{ value: 'nearest', label: 'der nähere Marker' },
			],
		},
		{
			key: 'places',
			label: 'Orte',
			type: 'list',
			min: 1,
			default: places,
			fields: [
				{ key: 'question', label: 'Frage', type: 'text', placeholder: 'Wo steht der Eiffelturm?' },
				{ key: 'location', label: 'Ort', type: 'location' },
			],
		},
	],
	messages: {
		NEXT: { from: 'gamemaster', schema: z.undefined() },
		REVEAL: { from: 'gamemaster', schema: z.undefined() },
		PLACE: {
			from: 'player',
			schema: z.object({
				lat: z.number().min(-90).max(90),
				lng: z.number().min(-180).max(180),
			}),
		},
		LOCK: { from: 'player', schema: z.undefined() },
	},

	create(ctx, settings, saved?: { number: number }) {
		const markers = new Map<PlayerId, Location>();
		const locked = new Set<PlayerId>();
		let place: Place | undefined;
		let number = saved?.number ?? 0;
		let open = false;
		let results: TeamResult[] | null = null;
		let winner: TeamId | null = null;
		let stopClock = () => {};

		const markersOf = (team: TeamId) =>
			ctx.teams
				.all()
				.find(({ id }) => id === team)!
				.members.flatMap((id) => markers.get(id) ?? []);

		function next() {
			if (open) return;
			const drawn = ctx.draw<Place>('places');
			if (!drawn) return;
			place = drawn;
			number += 1;
			markers.clear();
			locked.clear();
			results = null;
			winner = null;
			open = true;
			ctx.round.open({ mute: 'opponents' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, reveal);
		}

		function rate(team: TeamId): TeamResult {
			const points = markersOf(team);
			if (points.length === 0) return { team, point: null, km: null };
			const km = (point: Location) => distanceKm(point, place!.location);
			const point =
				settings.rating === 'middle'
					? middle(points)
					: points.reduce((a, b) => (km(b) < km(a) ? b : a));
			return { team, point, km: km(point) };
		}

		function reveal() {
			if (!open || !place) return;
			open = false;
			stopClock();
			results = ctx.teams.all().map(({ id }) => rate(id));

			const [a, b] = results.map(({ km }) => km ?? Infinity);
			winner = a === b ? null : results[a < b ? 0 : 1].team;
			const members = ctx.teams.all().find(({ id }) => id === winner)?.members ?? [];
			ctx.round.close(members);
			if (!winner) return;

			ctx.teams.addPoints(winner, 1);
			ctx.sound('reveal');
			if (ctx.teams.points(winner) >= settings.toWin) ctx.finish(winner);
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT') {
					if (!open && ctx.remaining('places') === 0) ctx.finish();
					else next();
				}
				if (type === 'REVEAL') reveal();
				if (!player || !open || locked.has(player)) return;
				if (type === 'PLACE') markers.set(player, payload as Location);
				if (type === 'LOCK' && markers.has(player)) {
					locked.add(player);
					// Auf Ausgefallene wartet niemand.
					if (ctx.players.all().every((p) => !p.connected || locked.has(p.id))) reveal();
				}
			},
			onPresence() {
				const present = ctx.players.all().filter((p) => p.connected);
				if (open && present.length > 0 && present.every((p) => locked.has(p.id))) reveal();
			},
			repeat() {
				open = false;
				next();
			},
			view(viewer): View {
				const team = viewer.role === 'player' ? viewer.team : null;
				const all = [...markers].map(([player, at]) => ({ player, at }));
				const own = team ? markersOf(team) : [];
				return {
					question: place?.question ?? null,
					number,
					open,
					// Gegner und Bühne erfahren vorher nur, wer festgelegt hat.
					markers: !open
						? all
						: team
							? all.filter(({ player }) => ctx.teams.of(player).id === team)
							: [],
					locked: [...locked],
					middle: open && own.length > 1 && settings.rating === 'middle' ? middle(own) : null,
					answer: place && (!open || viewer.role === 'gamemaster') ? place.location : null,
					results,
					winner,
					toWin: settings.toWin,
					left: ctx.remaining('places'),
				};
			},
			save: () => ({ number: open ? number - 1 : number }),
		};
	},
} satisfies ServerGame<Settings>;
