import type { ClientContext, GameState, PlayerId, TeamId } from 'gameshow-sdk/client';

/** Der aktuelle Stand als reaktive Werte für eine Svelte-Komponente. */
export function useGame<V>(getCtx: () => ClientContext<V>) {
	// Der Zugang gehört zum Spiel und wechselt nie, solange die Ansicht steht.
	const ctx = getCtx();
	let state = $state.raw<GameState<V>>(null!);
	const stop = ctx.subscribe((next) => (state = next));
	$effect(() => stop);

	const teamOf = (player: PlayerId | null | undefined) =>
		state.teams.find((team) => player && team.members.includes(player));

	return {
		get view() {
			return state.view;
		},
		get teams() {
			return state.teams;
		},
		get people() {
			return state.people;
		},
		get turn() {
			return state.turn;
		},
		get paused() {
			return state.paused;
		},
		get myTeam() {
			return teamOf(ctx.me);
		},
		teamOf,
		team: (id: TeamId | null | undefined) => state.teams.find((team) => team.id === id),
		/** Name fürs Bild: bei einer Person ihr Name, sonst der Teamname. */
		label: (id: TeamId | null | undefined) => {
			const team = state.teams.find((entry) => entry.id === id);
			if (!team) return '';
			return team.members.length === 1
				? (state.people.find((person) => person.id === team.members[0])?.name ?? team.name)
				: team.name;
		},
		name: (player: PlayerId | null | undefined) =>
			state.people.find((person) => person.id === player)?.name ?? '',
		color: (player: PlayerId | null | undefined) => teamOf(player)?.color ?? '#8f86b5',
	};
}

export const number = (value: number, decimals = 0) =>
	value.toLocaleString('de-CH', {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
	});
