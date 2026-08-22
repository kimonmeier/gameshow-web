import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KartenkundeGameManager } from './KartenkundeGameManager';
import { FakeShow, FakeSocket } from '../../testing/FakeShow';
import { PlayerId } from 'gameshow-lib/OpaqueTypes';
import { KartenkundeRoundResult } from 'gameshow-lib/games/kartenkunde/KartenkundeQuestion';

const BERLIN = { lat: 52.52, lng: 13.405 };
const MUNICH = { lat: 48.137, lng: 11.575 };
const HAMBURG = { lat: 53.551, lng: 9.993 };
const SYDNEY = { lat: -33.868, lng: 151.209 };

const QUESTIONS = [
	{ id: 'q1', question: 'Wo liegt Berlin?', location: BERLIN },
	{ id: 'q2', question: 'Wo liegt München?', location: MUNICH },
	{ id: 'q3', question: 'Wo liegt Hamburg?', location: HAMBURG },
];

describe('KartenkundeGameManager', () => {
	let show: FakeShow;
	let manager: KartenkundeGameManager;
	let playerA: PlayerId;
	let playerB: PlayerId;
	let socketA: FakeSocket;
	let socketB: FakeSocket;
	let gm: FakeSocket;

	beforeEach(() => {
		show = new FakeShow();
		manager = new KartenkundeGameManager(show.contextFor('kartenkunde'));
		playerA = show.addPlayer('A');
		playerB = show.addPlayer('B');
		socketA = show.connect(manager, playerA);
		socketB = show.connect(manager, playerB);
		gm = show.connectGamemaster(manager);
		// Both players guess simultaneously, so both hold control.
		show.giveControl(playerA, playerB);
		show.recorder.clear();
	});

	function start(pointsToWin = 2) {
		gm.fire('KARTENKUNDE_START', QUESTIONS, pointsToWin);
	}

	function lastResult(): KartenkundeRoundResult {
		const entries = show.recorder.of('KARTENKUNDE_REVEALED');
		return entries[entries.length - 1].args[0] as KartenkundeRoundResult;
	}

	describe('starting', () => {
		it('announces the game with its round target and question count', () => {
			start(2);

			expect(show.recorder.firstArgsOf('KARTENKUNDE_STARTED')).toEqual([2, 3]);
		});

		it('shows the first question immediately', () => {
			start();

			expect(show.recorder.firstArgsOf('KARTENKUNDE_QUESTION_SHOWN')).toEqual([
				'Wo liegt Berlin?',
				1,
			]);
		});

		it('tells the show core a game began', () => {
			const started = vi.fn();
			show.eventbus.registerToEvent({ event: 'GAME_STARTED', listener: started });

			start();

			expect(started).toHaveBeenCalledTimes(1);
		});

		it('rejects an empty question set', () => {
			expect(() => gm.fire('KARTENKUNDE_START', [], 2)).toThrow(/at least one question/i);
		});

		it('rejects a non-positive round target', () => {
			expect(() => gm.fire('KARTENKUNDE_START', QUESTIONS, 0)).toThrow(/positive/i);
		});
	});

	describe('keeping the answer secret', () => {
		it('never puts the correct location in the question event', () => {
			start();

			const args = show.recorder.firstArgsOf('KARTENKUNDE_QUESTION_SHOWN')!;
			expect(JSON.stringify(args)).not.toContain('52.52');
		});

		it('sends the answer preview to the gamemaster room only', () => {
			start();

			const preview = show.recorder.of('KARTENKUNDE_ANSWER_PREVIEW');
			expect(preview).toHaveLength(1);
			expect(preview[0].target).toBe('gameMaster');
		});

		it('reports that a guess was placed without revealing where', () => {
			start();
			show.recorder.clear();

			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);

			const placed = show.recorder.of('KARTENKUNDE_GUESS_PLACED');
			expect(placed).toHaveLength(1);
			expect(placed[0].args).toEqual([playerA]);
			expect(JSON.stringify(placed[0].args)).not.toContain('52.52');
		});

		it('keeps the answer out of the snapshot before the reveal', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);

			const snapshot = manager.getSnapshot()!;

			expect(snapshot.lastResult).toBeUndefined();
			expect(JSON.stringify(snapshot)).not.toContain('52.52');
		});

		it('includes the result in the snapshot after the reveal', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(manager.getSnapshot()!.lastResult).toBeDefined();
		});
	});

	describe('guessing', () => {
		it('lets a player replace their guess before locking in', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(lastResult().guesses[0].location).toEqual(BERLIN);
		});

		it('ignores a guess after locking in', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketA.fire('KARTENKUNDE_LOCK_IN');
			socketA.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(lastResult().guesses[0].location).toEqual(BERLIN);
		});

		it('will not lock in a player who has not guessed', () => {
			start();
			show.recorder.clear();

			socketA.fire('KARTENKUNDE_LOCK_IN');

			expect(show.recorder.sent('KARTENKUNDE_LOCKED_IN')).toBe(false);
		});

		it('reveals automatically once everyone has locked in', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);

			socketA.fire('KARTENKUNDE_LOCK_IN');
			expect(show.recorder.sent('KARTENKUNDE_REVEALED')).toBe(false);

			socketB.fire('KARTENKUNDE_LOCK_IN');
			expect(show.recorder.sent('KARTENKUNDE_REVEALED')).toBe(true);
		});

		it('ignores guesses once the round is revealed', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			gm.fire('KARTENKUNDE_REVEAL');
			show.recorder.clear();

			socketB.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);

			expect(show.recorder.sent('KARTENKUNDE_GUESS_PLACED')).toBe(false);
		});
	});

	describe('scoring a round', () => {
		it('awards the round to the closest guess', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', HAMBURG);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(lastResult().winnerId).toBe(playerA);
		});

		it('reports each guess with its distance', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			gm.fire('KARTENKUNDE_REVEAL');

			const [guess] = lastResult().guesses;
			expect(guess.distanceKm).toBeCloseTo(0, 5);
		});

		it('computes a plausible real-world distance', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);
			gm.fire('KARTENKUNDE_REVEAL');

			// Berlin to Munich is roughly 500 km as the crow flies.
			expect(lastResult().guesses[0].distanceKm).toBeGreaterThan(450);
			expect(lastResult().guesses[0].distanceKm).toBeLessThan(550);
		});

		it('reports the score to the show core', () => {
			const scored = vi.fn();
			show.eventbus.registerToEvent({ event: 'PLAYER_SCORED', listener: scored });

			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(scored).toHaveBeenCalledTimes(1);
			expect(scored.mock.calls[0][0].payload).toEqual({ playerId: playerA, points: 1 });
		});

		it('awards nobody when both guesses are identical', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(lastResult().winnerId).toBeNull();
		});

		it('awards nobody when nobody guessed', () => {
			start();
			gm.fire('KARTENKUNDE_REVEAL');

			expect(lastResult().winnerId).toBeNull();
			expect(lastResult().guesses).toHaveLength(0);
		});

		it('ignores a second reveal for the same round', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			gm.fire('KARTENKUNDE_REVEAL');
			gm.fire('KARTENKUNDE_REVEAL');

			expect(show.recorder.count('KARTENKUNDE_REVEALED')).toBe(1);
		});

		it('broadcasts the running round tally', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');

			const scores = show.recorder
				.of('KARTENKUNDE_SCORES')
				.pop()!.args[0] as { playerId: PlayerId; roundsWon: number }[];

			expect(scores.find((entry) => entry.playerId === playerA)?.roundsWon).toBe(1);
			expect(scores.find((entry) => entry.playerId === playerB)?.roundsWon).toBe(0);
		});
	});

	describe('progressing through the game', () => {
		it('moves to the next question', () => {
			start();
			gm.fire('KARTENKUNDE_REVEAL');
			show.recorder.clear();

			gm.fire('KARTENKUNDE_NEXT_QUESTION');

			expect(show.recorder.firstArgsOf('KARTENKUNDE_QUESTION_SHOWN')).toEqual([
				'Wo liegt München?',
				2,
			]);
		});

		it('clears the previous round when moving on', () => {
			start();
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketA.fire('KARTENKUNDE_LOCK_IN');
			gm.fire('KARTENKUNDE_REVEAL');
			gm.fire('KARTENKUNDE_NEXT_QUESTION');

			expect(manager.getSnapshot()!.lockedIn).toEqual([]);
		});

		it('finishes once a player reaches the round target', () => {
			const finished = vi.fn();
			show.eventbus.registerToEvent({
				event: 'FINISH_GAME_ANNOUNCE_WINNER',
				listener: finished,
			});

			start(2);

			// Round 1 to A.
			socketA.fire('KARTENKUNDE_PLACE_GUESS', BERLIN);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');
			expect(finished).not.toHaveBeenCalled();

			// Round 2 to A as well, hitting the target of 2.
			gm.fire('KARTENKUNDE_NEXT_QUESTION');
			socketA.fire('KARTENKUNDE_PLACE_GUESS', MUNICH);
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			gm.fire('KARTENKUNDE_REVEAL');

			expect(finished, 'must not finish before the reveal has been seen').not.toHaveBeenCalled();
			show.advance(8_000);
			expect(finished).toHaveBeenCalledTimes(1);
		});

		it('finishes when the questions run out', () => {
			const finished = vi.fn();
			show.eventbus.registerToEvent({
				event: 'FINISH_GAME_ANNOUNCE_WINNER',
				listener: finished,
			});

			start(99);
			for (let i = 0; i < QUESTIONS.length; i++) {
				gm.fire('KARTENKUNDE_REVEAL');
				gm.fire('KARTENKUNDE_NEXT_QUESTION');
			}

			expect(finished).toHaveBeenCalledTimes(1);
		});

		it('has no snapshot before the game starts', () => {
			expect(manager.getSnapshot()).toBeUndefined();
		});
	});

	describe('gamemaster-only controls', () => {
		it('refuses a player trying to start the game', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

			socketA.fire('KARTENKUNDE_START', QUESTIONS, 2);

			expect(show.recorder.sent('KARTENKUNDE_STARTED')).toBe(false);
			warn.mockRestore();
		});

		it('refuses a player trying to reveal early', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			start();
			socketB.fire('KARTENKUNDE_PLACE_GUESS', SYDNEY);
			show.recorder.clear();

			socketA.fire('KARTENKUNDE_REVEAL');

			expect(show.recorder.sent('KARTENKUNDE_REVEALED')).toBe(false);
			warn.mockRestore();
		});

		it('refuses a player trying to skip a question', () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			start();
			show.recorder.clear();

			socketA.fire('KARTENKUNDE_NEXT_QUESTION');

			expect(show.recorder.sent('KARTENKUNDE_QUESTION_SHOWN')).toBe(false);
			warn.mockRestore();
		});
	});
});
