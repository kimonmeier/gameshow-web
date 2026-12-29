import type { ShowView } from 'gameshow-lib/protocol';
import type { TeamId } from 'gameshow-sdk';

const PLAIN_NAME = /^Team (Violett|Cyan)$/;

/** Bei einer Person ihr Name, sonst der Teamname. Ein eigener Teamname gilt immer. */
export function labelOf(view: Pick<ShowView, 'teams' | 'people'>, id: TeamId | null): string {
	const team = view.teams.find((entry) => entry.id === id);
	if (!team) return '';
	if (team.members.length !== 1 || !PLAIN_NAME.test(team.name)) return team.name;
	return view.people.find((person) => person.id === team.members[0])?.name ?? team.name;
}

export const nameOf = (view: Pick<ShowView, 'people'>, id: string | null) =>
	view.people.find((person) => person.id === id)?.name ?? '';
