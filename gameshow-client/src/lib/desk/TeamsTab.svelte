<script lang="ts">
	import type { PersonView, ShowView } from 'gameshow-lib/protocol';
	import type { PlayerId, TeamId } from 'gameshow-sdk';
	import { isTeamPlay, sideName } from 'gameshow-sdk/label';
	import { act } from './act.svelte';

	let { view }: { view: ShowView } = $props();
	const fixed = $derived(view.phase === 'game');
	const teamPlay = $derived(isTeamPlay(view.teams));
	const columns = $derived([
		...view.teams.map((team) => ({
			id: team.id as TeamId | null,
			name: team.members.length > 1 ? team.name : sideName(team),
			isTeam: team.members.length > 1,
			color: team.color,
		})),
		{ id: null, name: 'Bank', isTeam: false, color: '#8f86b5' },
	]);
	let over = $state<TeamId | null | undefined>();

	const assign = (player: PlayerId, team: TeamId | null) => act({ do: 'assign', player, team });
	function drop(event: DragEvent, team: TeamId | null) {
		event.preventDefault();
		over = undefined;
		const id = event.dataTransfer?.getData('text/plain');
		if (id) void assign(id as PlayerId, team);
	}
	function kick(person: PersonView) {
		if (confirm(`${person.name} aus der Show entfernen?`)) {
			void act({ do: 'kick', player: person.id });
		}
	}
</script>

<p class="muted">
	{fixed
		? 'Während eines Spiels wechselt niemand den Platz.'
		: teamPlay
			? 'Ziehe die Personen in ein Team oder wähle es aus.'
			: 'Es spielt jeder für sich. Ab zwei Personen auf einer Seite wird daraus ein Team.'}
</p>
<div class="columns">
	{#each columns as column (column.id)}
		<section
			class={['panel', over === column.id && 'over']}
			style="--c: {column.color}"
			role="group"
			aria-label={column.name}
			ondragover={(event) => {
				event.preventDefault();
				over = column.id;
			}}
			ondragleave={() => (over = undefined)}
			ondrop={(event) => drop(event, column.id)}
		>
			{#if column.isTeam}
				<input
					aria-label="Teamname"
					value={column.name}
					maxlength="40"
					disabled={fixed}
					onchange={(e) => act({ do: 'renameTeam', team: column.id!, name: e.currentTarget.value })}
				/>
			{:else}
				<h2>{column.name}</h2>
			{/if}
			{#each view.people.filter((person) => person.team === column.id) as person (person.id)}
				<div
					class="person"
					role="listitem"
					draggable={!fixed}
					ondragstart={(event) => event.dataTransfer?.setData('text/plain', person.id)}
				>
					<input
						aria-label="Name"
						value={person.name}
						maxlength="40"
						onchange={(e) =>
							act({ do: 'renamePlayer', player: person.id, name: e.currentTarget.value })}
					/>
					<select
						aria-label="{teamPlay ? 'Team' : 'Seite'} von {person.name}"
						value={person.team ?? ''}
						disabled={fixed}
						onchange={(e) => assign(person.id, (e.currentTarget.value || null) as TeamId | null)}
					>
						{#each columns as { id, name } (id)}<option value={id ?? ''}>{name}</option>{/each}
					</select>
					<button type="button" class="small" onclick={() => kick(person)}>Entfernen</button>
				</div>
			{:else}
				<p class="muted">Leer</p>
			{/each}
		</section>
	{/each}
</div>

<style>
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
		gap: 1rem;
		margin-top: 1rem;
	}
	section {
		border-top: 5px solid var(--c);
	}
	.over {
		background: color-mix(in srgb, var(--c) 18%, var(--panel));
	}
	.person {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		padding: 0.7rem;
		border-radius: 0.8rem;
		background: var(--panel-2);
	}
	.person[draggable='true'] {
		cursor: grab;
	}
	.person input {
		grid-column: 1 / -1;
	}
</style>
