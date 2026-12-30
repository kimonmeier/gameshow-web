import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import type { Location } from 'gameshow-sdk/settings';
import {
	choice,
	int,
	list,
	location,
	num,
	object,
	orNone,
	player,
	playerValue,
	setValue,
	team,
	text,
	value,
} from 'gameshow-sdk/values';
import { z } from 'zod';
import { EUROPE, distanceKm, middle } from '../geo';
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
	map: Look;
}
/** Einfarbiges Land wie im Fernsehen oder ein Satellitenbild. */
export type Look = 'plain' | 'satellite';
export interface TeamResult {
	team: TeamId;
	/** Punkt, der zählt: die Mitte oder der nähere Marker. */
	point: Location | null;
	km: number | null;
}
/** Suchen, dann einzeln die Marker, dann die Lösung, zuletzt die Distanzen. */
export type Step = 'idle' | 'search' | 'closed' | 'answer' | 'distances';

export interface View {
	question: string | null;
	number: number;
	step: Step;
	/** Wessen Marker der Gamemaster schon gezeigt hat. */
	shown: TeamId[];
	markers: { player: PlayerId; at: Location }[];
	locked: PlayerId[];
	/** Mitte des eigenen Teams, solange es sucht. */
	middle: Location | null;
	/** Vor der Auflösung nur beim Gamemaster. */
	answer: Location | null;
	/** Vor den Distanzen nur beim Gamemaster. */
	results: TeamResult[] | null;
	winner: TeamId | null;
	toWin: number;
	left: number;
	map: Look;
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
			label: 'Bei 2 gegen 2 zählt',
			type: 'select',
			default: 'middle',
			options: [
				{ value: 'middle', label: 'die Mitte beider Marker' },
				{ value: 'nearest', label: 'der nähere Marker' },
			],
		},
		{
			key: 'map',
			label: 'Karte',
			type: 'select',
			default: 'plain',
			options: [
				{ value: 'plain', label: 'einfarbig' },
				{ value: 'satellite', label: 'Satellitenbild' },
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
				{ key: 'location', label: 'Ort', type: 'location', bounds: EUROPE },
			],
		},
	],
	practice: { places: [{ question: 'Wo liegt Bern?', location: { lat: 46.948, lng: 7.4474 } }] },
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
		SHOW: { from: 'gamemaster', schema: z.string() },
		ANSWER: { from: 'gamemaster', schema: z.undefined() },
		DISTANCES: { from: 'gamemaster', schema: z.undefined() },
		LOCK: { from: 'player', schema: z.undefined() },
	},

	create(ctx, settings, saved?: { number: number }) {
		const markers = new Map<PlayerId, Location>();
		const locked = new Set<PlayerId>();
		let place: Place | undefined;
		let number = saved?.number ?? 0;
		const shown = new Set<TeamId>();
		let step: Step = 'idle';
		let results: TeamResult[] | null = null;
		let winner: TeamId | null = null;
		let stopClock = () => {};

		const markersOf = (team: TeamId) =>
			ctx.teams
				.all()
				.find(({ id }) => id === team)!
				.members.flatMap((id) => markers.get(id) ?? []);

		function next() {
			if (step !== 'idle' && step !== 'distances') return;
			const drawn = ctx.draw<Place>('places');
			if (!drawn) return;
			place = drawn;
			number += 1;
			markers.clear();
			locked.clear();
			shown.clear();
			results = null;
			winner = null;
			step = 'search';
			ctx.sound('question');
			ctx.round.open({ mute: 'opponents' });
			stopClock = ctx.clock.countdown(settings.seconds * 1000, close);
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

		const rateAll = () => ctx.teams.all().map(({ id }) => rate(id));
		function nearest(rated: TeamResult[]): TeamId | null {
			const [a, b] = rated.map(({ km }) => km ?? Infinity);
			return a === b ? null : rated[a < b ? 0 : 1].team;
		}

		/** Alle sind fertig oder die Zeit ist um. Zu sehen ist noch nichts. */
		function close() {
			if (step !== 'search' || !place) return;
			step = 'closed';
			stopClock();
			const best = nearest(rateAll());
			ctx.round.close(ctx.teams.all().find(({ id }) => id === best)?.members ?? []);
		}

		function show(team: TeamId) {
			if (step !== 'closed' || shown.has(team) || markersOf(team).length === 0) return;
			shown.add(team);
			ctx.sound('reveal');
		}

		function showAnswer() {
			const waiting = ctx.teams.all().some(({ id }) => !shown.has(id) && markersOf(id).length > 0);
			if (step !== 'closed' || waiting) return;
			step = 'answer';
			ctx.sound('reveal');
		}

		/** Erst jetzt steht fest, wer den Punkt bekommt. */
		function showDistances() {
			if (step !== 'answer' || !place) return;
			step = 'distances';
			results = rateAll();
			winner = nearest(results);
			if (!winner) return;

			ctx.teams.addPoints(winner, 1);
			ctx.sound('right');
			if (ctx.teams.points(winner) >= settings.toWin) ctx.finish(winner);
		}

		return {
			onMessage(type, payload, player) {
				if (type === 'NEXT') {
					const done = step === 'idle' || step === 'distances';
					if (done && ctx.remaining('places') === 0) ctx.finish();
					else next();
				}
				if (type === 'REVEAL') close();
				if (type === 'SHOW') {
					const team = ctx.teams.all().find(({ id }) => id === payload);
					if (team) show(team.id);
				}
				if (type === 'ANSWER') showAnswer();
				if (type === 'DISTANCES') showDistances();
				if (!player || step !== 'search' || locked.has(player)) return;
				if (type === 'PLACE') markers.set(player, payload as Location);
				if (type === 'LOCK' && markers.has(player)) {
					locked.add(player);
					ctx.sound('lock');
					// Auf Ausgefallene wartet niemand.
					if (ctx.players.all().every((p) => !p.connected || locked.has(p.id))) close();
				}
			},
			onPresence() {
				const present = ctx.players.all().filter((p) => p.connected);
				if (step === 'search' && present.length > 0 && present.every((p) => locked.has(p.id)))
					close();
			},
			repeat() {
				step = 'idle';
				next();
			},
			view(viewer): View {
				// Seine eigenen Marker sieht ein Team beim Setzen, danach sehen alle dasselbe.
				const team = viewer.role === 'player' && step === 'search' ? viewer.team : null;
				const master = viewer.role === 'gamemaster';
				const all = [...markers].map(([player, at]) => ({ player, at }));
				const solved = step === 'answer' || step === 'distances';
				const own = team ? markersOf(team) : [];
				return {
					question: place?.question ?? null,
					number,
					step,
					shown: [...shown],
					markers: all.filter(({ player }) => {
						const owner = ctx.teams.of(player).id;
						return master || owner === team || shown.has(owner);
					}),
					locked: [...locked],
					middle: own.length > 1 && settings.rating === 'middle' ? middle(own) : null,
					answer: place && (solved || master) ? place.location : null,
					results: results ?? (master && place && (step === 'closed' || solved) ? rateAll() : null),
					winner,
					toWin: settings.toWin,
					left: ctx.remaining('places'),
					map: settings.map,
				};
			},
			save: () => ({ number: step === 'idle' || step === 'distances' ? number : number - 1 }),
			values: () => ({
				place: value(
					'Gesuchter Ort',
					orNone(object({ question: ['Frage', text], location: ['Ort', location] })),
					() => place ?? null,
					(next) => (place = next ?? undefined),
				),
				number: value(
					'Nummer der Runde',
					int(),
					() => number,
					(next) => (number = next),
				),
				step: value(
					'Schritt',
					choice({
						idle: 'wartet auf den ersten Ort',
						search: 'es wird gesucht',
						closed: 'Marker zeigen',
						answer: 'Lösung sichtbar',
						distances: 'Distanzen sichtbar',
					}),
					() => step,
					(next: Step) => (step = next),
				),
				shown: setValue('Marker schon gezeigt', team, shown),
				markers: playerValue('Marker', location, markers),
				locked: setValue('Festgelegt', player, locked),
				results: value(
					'Auswertung',
					orNone(
						list(
							object({
								team: ['Team', team],
								point: ['Punkt, der zählt', orNone(location)],
								km: ['Entfernung', orNone(num(0, 21_000, 'km'))],
							}),
						),
					),
					() => results,
					(next) => (results = next),
				),
				winner: value(
					'Punkt für',
					orNone(team),
					() => winner,
					(next) => (winner = next),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
