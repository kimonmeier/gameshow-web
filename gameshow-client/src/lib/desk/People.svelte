<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import { act } from './act.svelte';

	/** Rechte Spalte: Punkte pro Seite und der Zustand jeder Person, immer sichtbar. */
	let { view }: { view: ShowView } = $props();
	const desk = $derived(view.desk!);
	const seated = $derived(view.people.filter((person) => person.team));
	const allShown = $derived(seated.every((person) => person.cameraShown));
	const CAMERA = { none: 'keine Kamera', starting: 'Kamera startet', live: '', failed: 'Kamera fehlt' };
</script>

<aside>
	{#if seated.length}
		<button
			type="button"
			class={[!allShown && 'main']}
			onclick={() => act({ do: 'showCamera', on: !allShown })}
		>
			{allShown ? 'Kameras ausblenden' : 'Kameras einblenden'}
		</button>
	{/if}
	{#each view.teams as team (team.id)}
		<section style="--c: {team.color}">
			<header>
				<b>{labelOf(view, team.id)}</b>
			</header>
			{#each [['game', 'Spiel', team.gamePoints], ['show', 'Show', team.showPoints]] as const as [kind, label, points] (kind)}
				<div class="points">
					<span>{label}</span>
					<button
						type="button"
						class="small"
						aria-label="{label}: ein Punkt weniger"
						onclick={() => act({ do: 'points', team: team.id, kind, delta: -1 })}>−</button
					>
					<em>{points}</em>
					<button
						type="button"
						class="small"
						aria-label="{label}: ein Punkt mehr"
						onclick={() => act({ do: 'points', team: team.id, kind, delta: 1 })}>+</button
					>
				</div>
			{/each}
			{#each view.people.filter((person) => person.team === team.id) as person (person.id)}
				{const status = $derived(desk.status[person.id])}
				<div class="person">
					{#if view.fairplay !== 'relaxed'}<i class={status.light} title="Fairplay"></i>{/if}
					<!-- Allein steht der Name schon oben. -->
					{#if team.members.length > 1}<b>{person.name}</b>{/if}
					{#if view.phase === 'game'}
						<button
							type="button"
							class={['small', view.turn === person.id && 'main']}
							onclick={() =>
								act({ do: 'turn', player: view.turn === person.id ? null : person.id })}
						>
							{view.turn === person.id ? 'am Zug' : 'Zug geben'}
						</button>
					{/if}
					<button
						type="button"
						class="small"
						aria-label="Kamera von {person.name} {person.cameraShown ? 'ausblenden' : 'einblenden'}"
						onclick={() =>
							act({ do: 'showCamera', player: person.id, on: !person.cameraShown })}
					>
						{person.cameraShown ? 'Bild aus' : 'Bild an'}
					</button>
					<small class={[!person.connected && 'error']}>
						{[
							person.connected ? `${Math.round(status.roundTrip)} ms` : 'nicht verbunden',
							status.away && 'anderes Fenster',
							person.connected && !status.ready && 'lädt Spiel',
							person.connected && CAMERA[person.cameraStatus],
						]
							.filter(Boolean)
							.join(', ')}
					</small>
				</div>
			{:else}
				<p class="muted">Noch niemand</p>
			{/each}
		</section>
	{/each}
	<p class="muted">
		{desk.stageConnected
			? desk.stageReady
				? 'Die Bühne ist bereit.'
				: 'Die Bühne lädt das Spiel.'
			: 'Keine Bühne verbunden.'}
	</p>
	{#if desk.canUndo}
		<button type="button" onclick={() => act({ do: 'undo' })}>Zurücknehmen: {desk.canUndo}</button>
	{/if}
</aside>

<style>
	aside {
		display: grid;
		gap: 0.9rem;
		align-content: start;
	}
	section {
		display: grid;
		gap: 0.5rem;
		padding: 0.9rem;
		border: 1px solid var(--line);
		border-top: 5px solid var(--c);
		border-radius: 0.9rem;
		background: var(--panel);
	}
	header b {
		font-size: 1.1rem;
	}
	.points {
		display: grid;
		grid-template-columns: 1fr auto 2.2rem auto;
		align-items: center;
		text-align: center;
	}
	.points span {
		text-align: left;
	}
	em {
		font-size: 1.2rem;
		font-style: normal;
		font-weight: 700;
	}
	.person {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.1rem 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--line);
	}
	.person button {
		margin-left: auto;
	}
	small {
		flex-basis: 100%;
		color: var(--muted);
	}
	small.error {
		color: var(--bad);
	}
	i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 50%;
		background: var(--good);
	}
	i.yellow {
		background: var(--gold);
	}
	i.red {
		background: var(--bad);
		box-shadow: 0 0 12px var(--bad);
	}
</style>
