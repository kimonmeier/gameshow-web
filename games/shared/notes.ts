import type { GameContext, MessageRule, PlayerId, TeamId, Viewer } from 'gameshow-sdk';
import { z } from 'zod';

export type Notes = Record<TeamId, string>;

export const noteMessages = {
	NOTE: { from: 'player', schema: z.string().max(300) },
} satisfies Record<string, MessageRule>;

/** Notizen, die sich ein Team teilt. Die Gegenseite bekommt sie nie, die Bühne nur mit `stage`. */
export function createNotes(ctx: GameContext, { stage = false } = {}) {
	const notes = new Map<TeamId, string>();
	return {
		clear: () => notes.clear(),
		/** Gibt `true` zurück, wenn die Nachricht eine Notiz war. */
		onMessage(type: string, payload: unknown, player: PlayerId | null): boolean {
			if (type !== 'NOTE' || !player) return false;
			notes.set(ctx.teams.of(player).id, payload as string);
			return true;
		},
		view: (viewer: Viewer): Notes =>
			Object.fromEntries(
				[...notes].filter(
					([team]) =>
						viewer.role === 'gamemaster' ||
						(viewer.role === 'stage' ? stage : viewer.team === team),
				),
			),
	};
}
