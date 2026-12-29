import type { GameContext, PlayerId, TeamId } from 'gameshow-sdk';

/** Ton und Punkt nach dem Urteil des Gamemasters. Gibt zurück, wer den Punkt bekommt. */
export function award(
	ctx: GameContext,
	player: PlayerId,
	right: boolean,
	{ toWin, wrongGivesPoint }: { toWin: number; wrongGivesPoint: boolean },
): TeamId | null {
	const own = ctx.teams.of(player).id;
	const winner = right ? own : wrongGivesPoint ? ctx.teams.other(own).id : null;
	ctx.sound(right ? 'right' : 'wrong');
	if (!winner) return null;
	ctx.teams.addPoints(winner, 1);
	if (ctx.teams.points(winner) >= toWin) ctx.finish(winner);
	return winner;
}
