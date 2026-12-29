import type { ShowView } from 'gameshow-lib/protocol';
import type { TeamId } from 'gameshow-sdk';
import { teamLabel } from 'gameshow-sdk/label';

/** Bei einer Person ihr Name, sonst der Teamname. */
export function labelOf(view: Pick<ShowView, 'teams' | 'people'>, id: TeamId | null): string {
	const team = view.teams.find((entry) => entry.id === id);
	return team ? teamLabel(team, view.people) : '';
}

export const nameOf = (view: Pick<ShowView, 'people'>, id: string | null) =>
	view.people.find((person) => person.id === id)?.name ?? '';
