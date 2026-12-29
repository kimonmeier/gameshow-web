<script lang="ts">
	import type { ClientContext, Location } from 'gameshow-sdk/client';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import Map, { type Pin } from './Map.svelte';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const locked = $derived(!!ctx.me && view.locked.includes(ctx.me));
	const placed = $derived(view.markers.some(({ player }) => player === ctx.me));
	const canPlace = $derived(ctx.role === 'player' && view.open && !locked && !game.paused);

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
		...(view.results ?? []).flatMap(({ team, point }) =>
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
		...(view.answer && !view.open
			? [{ id: 'ziel', at: view.answer, color: '#fcd34d', label: 'Hier', kind: 'answer' as const }]
			: []),
	]);
	const lines = $derived(
		(view.results ?? []).flatMap(({ team, point }) =>
			point && view.answer
				? [{ from: point, to: view.answer, color: game.team(team)?.color ?? '#fff' }]
				: [],
		),
	);
	const pick = (at: Location) => ctx.send('PLACE', at);
</script>

<div class="wrap">
	<h1>{view.question ?? 'Gleich kommt der erste Ort'}</h1>
	<div class="map"><Map {pins} {lines} onpick={canPlace ? pick : undefined} /></div>
	<div class="bar">
		{#if view.results}
			{#each view.results as { team, km } (team)}
				<span class={['tag', team === view.winner && 'win']} style="--c: {game.team(team)?.color}">
					{game.label(team)}: {km === null ? 'kein Marker' : `${number(km)} km`}
				</span>
			{/each}
			{#if !view.winner}<span>Niemand liegt vorne</span>{/if}
		{:else if view.open && ctx.role === 'player' && ctx.me}
			{#if locked}
				<span>Festgelegt. Warte auf die anderen …</span>
			{:else}
				<button type="button" disabled={!placed || game.paused} onclick={() => ctx.send('LOCK')}>
					Marker festlegen
				</button>
				<span class="muted"
					>{placed
						? 'Du kannst ihn noch verschieben.'
						: 'Klick auf die Karte. Das Mausrad zoomt.'}</span
				>
			{/if}
		{:else if view.open}
			{#each game.people as person (person.id)}
				<span
					class={['tag', view.locked.includes(person.id) && 'win']}
					style="--c: {game.color(person.id)}"
				>
					{person.name}{view.locked.includes(person.id) ? ' ist fertig' : ' sucht …'}
				</span>
			{/each}
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) 3rem;
		gap: 0.7rem;
		width: 100%;
		height: 100%;
	}
	h1 {
		margin: 0;
		text-align: center;
		font: 400 clamp(1.5rem, 5cqh, 3.2rem) / 1.1 var(--font-show);
		text-wrap: balance;
	}
	.map {
		min-height: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.7rem;
		font-size: 1.15rem;
	}
	.tag {
		padding: 0.35rem 1rem;
		border: 2px solid var(--c);
		border-radius: 2rem;
	}
	.win {
		background: var(--c);
		color: #0f0d17;
		font-weight: 700;
	}
	.muted {
		color: var(--muted);
	}
	button {
		padding: 0.65rem 1.4rem;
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
</style>
