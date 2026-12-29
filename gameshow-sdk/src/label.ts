import type { PlayerId, TeamId } from './index';

type Side = { id: TeamId; name: string; members: PlayerId[] };

const COLORS: Record<string, string> = { violett: 'Violett', cyan: 'Cyan' };

/** Neutrale Bezeichnung einer Seite, solange dort kein Team aus zwei Personen spielt. */
export const sideName = (team: Pick<Side, 'id' | 'name'>) => COLORS[team.id] ?? team.name;

/** Wer allein spielt, ist kein Team: Dann steht überall der Name der Person. */
export function teamLabel(team: Side, people: { id: PlayerId; name: string }[]): string {
	if (team.members.length > 1) return team.name;
	return people.find(({ id }) => id === team.members[0])?.name ?? sideName(team);
}

/** Erst ab zwei Personen auf einer Seite gibt es Teams. */
export const isTeamPlay = (teams: Pick<Side, 'members'>[]) =>
	teams.some(({ members }) => members.length > 1);
