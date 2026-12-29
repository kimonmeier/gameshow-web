<script lang="ts">
	import type { ClientContext, Location } from 'gameshow-sdk/client';
	import { number, useGame } from '../../shared/game.svelte';
	import { distanceKm } from '../geo';
	import type { View } from '../server';
	import Map, { type Pin } from './Map.svelte';

	/** Die Karte liegt ganz oben hinter der Gamemaster-Kamera, darunter stehen Frage und Knopf. */
	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const searching = $derived(view.step === 'search');
	const solved = $derived(view.step === 'answer' || view.step === 'distances');
	const locked = $derived(!!ctx.me && view.locked.includes(ctx.me));
	const placed = $derived(view.markers.some(({ player }) => player === ctx.me));
	const plays = $derived(ctx.role === 'player' && !!ctx.me);
	/** Erst mit den Distanzen, auch in der Vorschau des Gamemasters. */
	const results = $derived(view.step === 'distances' ? (view.results ?? []) : []);

	const pins = $derived<Pin[]>([
		...view.markers.map(({ player, at }) => ({
			id: player,
			at,
			color: game.color(player),
			label: game.name(player),
			kind: 'marker' as const,
		})),
		...(view.middle
			? [{ id: 'mitte', at: view.middle, color: '#fff', label: 'Mitte', kind: 'middle' as const }]
			: []),
		...results.flatMap(({ team, point }) =>
			point && !view.markers.some(({ at }) => at.lat === point.lat && at.lng === point.lng)
				? [
						{
							id: `mitte-${team}`,
							at: point,
							color: game.team(team)?.color ?? '#fff',
							label: 'Mitte',
							kind: 'middle' as const,
						},
					]
				: [],
		),
		...(view.answer && solved
			? [{ id: 'ziel', at: view.answer, color: '#fcd34d', label: 'Hier', kind: 'answer' as const }]
			: []),
	]);
	const lines = $derived(
		results.flatMap(({ team, point }) =>
			point && view.answer
				? [{ from: point, to: view.answer, color: game.team(team)?.color ?? '#fff' }]
				: [],
		),
	);
	/** Der Nächste zuoberst. Im Team stehen darunter die einzelnen Marker. */
	const table = $derived(
		[...results]
			.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity))
			.map(({ team, km }) => {
				const members = game.team(team)?.members ?? [];
				return {
					team,
					km,
					people: (members.length > 1 ? members : []).map((player) => {
						const at = view.markers.find((marker) => marker.player === player)?.at;
						return { player, km: at && view.answer ? distanceKm(at, view.answer) : null };
					}),
				};
			}),
	);
	const gap = $derived(
		table.length === 2 && table[0].km !== null && table[1].km !== null
			? table[1].km - table[0].km
			: null,
	);
	const distance = (km: number | null) => (km === null ? 'kein Marker' : `${number(km)} km`);
	const pick = (at: Location) => ctx.send('PLACE', at);
</script>

<div class="wrap">
	<div class="map">
		<Map
			{pins}
			{lines}
			step={view.step}
			look={view.map}
			onpick={plays && searching && !locked && !game.paused ? pick : undefined}
		/>
	</div>
	<div class="head">
		<h1>{view.question ?? 'Gleich kommt der erste Ort'}</h1>
		<div class="action">
			{#if plays && searching}
				{#if locked}
					<p>Festgelegt. Warte auf die anderen …</p>
				{:else}
					<button type="button" disabled={!placed || game.paused} onclick={() => ctx.send('LOCK')}>
						Marker festlegen
					</button>
					<p class="muted">
						{placed ? 'Du kannst ihn noch verschieben.' : 'Klick auf die Karte.'}
					</p>
				{/if}
			{/if}
		</div>
	</div>
	{#if table.length}
		<div class="result">
			<table>
				<thead><tr><th>Entfernung zum Ziel</th><th></th></tr></thead>
				<tbody>
					{#each table as { team, km, people } (team)}
						<tr class={['main', team === view.winner && 'win']} style="--c: {game.team(team)?.color}">
							<td>{game.label(team)}</td><td>{distance(km)}</td>
						</tr>
						{#each people as person (person.player)}
							<tr class="person"><td>{game.name(person.player)}</td><td>{distance(person.km)}</td></tr>
						{/each}
					{/each}
				</tbody>
				{#if gap !== null}
					<tfoot><tr><td>Unterschied</td><td>{distance(gap)}</td></tr></tfoot>
				{/if}
			</table>
		</div>
	{/if}
</div>

<style>
	.wrap {
		--gap: 0.8rem;
		/* Mindestens so viel bleibt unter der Karte frei. */
		--foot: 5.5rem;
		position: relative;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		justify-items: center;
		width: 100%;
		height: 100%;
		font-size: clamp(0.9rem, 2.2cqh, 1.4rem);
	}
	/* So gross, wie 16:9 zwischen den Kandidaten Platz hat. */
	.map {
		/* Leaflet hebt seine Ebenen an, die Tabelle muss trotzdem darüber liegen. */
		isolation: isolate;
		width: min(100cqw - 2 * var(--side, 0px) - 2 * var(--gap), (100cqh - var(--foot)) * 16 / 9);
		aspect-ratio: 16 / 9;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-content: center;
		align-items: center;
		justify-content: center;
		gap: 0.6rem 2rem;
		width: calc(100cqw - 2 * var(--side, 0px) - 2 * var(--gap));
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.3rem, min(6cqh, 3.6cqw), 4rem) / 1.1 var(--font-show);
		text-wrap: balance;
	}
	.action {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.action:empty {
		display: none;
	}
	.result {
		position: absolute;
		top: 1.2rem;
		left: 0;
		z-index: 1;
		padding: 0.5rem;
		border-radius: 0.9rem;
		background: #171426f2;
		box-shadow: 0 0.4rem 1.6rem #0009;
		animation: in 0.5s;
	}
	p {
		margin: 0;
	}
	table {
		border-collapse: collapse;
	}
	th {
		padding: 0 0.6rem 0.3rem;
		color: var(--muted);
		font-weight: 500;
		text-align: left;
	}
	td {
		padding: 0.12rem 0.6rem;
	}
	td:last-child {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.main {
		border-left: 0.3rem solid var(--c);
		border-top: 0.3rem solid transparent;
		background: color-mix(in srgb, var(--c) 18%, transparent);
		background-clip: padding-box;
		font-weight: 700;
	}
	.win {
		background-color: var(--c);
		color: #0f0d17;
	}
	.person,
	tfoot {
		color: var(--muted);
	}
	.person td {
		padding-block: 0;
		font-size: 0.9em;
	}
	tfoot td {
		padding-top: 0.35rem;
	}
	.muted {
		color: var(--muted);
	}
	button {
		padding: 0.8rem 1.4rem;
		border: 0;
		border-radius: 0.8rem;
		background: #34d399;
		color: #022c22;
		font: 700 1.1rem var(--font-ui);
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateX(-1rem);
		}
	}
</style>
