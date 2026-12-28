import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { buzzers, buzzerTimeRemaining } from './BuzzerStore';
import {
	buzzerLastSecondSound,
	buzzerSecondsSound,
	buzzerSound,
	buzzerSoundPlayed
} from './AudioStore';
import type { Sound } from '$lib/components/sounds/Sound';

/** The real sounds are created by the root layout, which no unit test runs. */
function silentSound(): Sound {
	return { play: () => {}, stop: () => {} } as unknown as Sound;
}

describe('buzzer leaderboard', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		buzzerSound.set(silentSound());
		buzzerSecondsSound.set(silentSound());
		buzzerLastSecondSound.set(silentSound());
		buzzerSoundPlayed.set(false);
		buzzers.clearBuzzing();
	});

	afterEach(() => {
		buzzers.clearBuzzing();
		vi.useRealTimers();
	});

	it('orders the earliest buzz first', () => {
		buzzers.playerBuzzed('slow', 5_000);
		buzzers.playerBuzzed('fast', 1_000);

		// Regression: the old comparator took one argument and returned a
		// timestamp, so the list was never sorted and the trophy could go to
		// the slowest player.
		expect(get(buzzers).map((entry) => entry.playerId)).toEqual(['fast', 'slow']);
	});

	it('keeps the order stable as more players buzz', () => {
		buzzers.playerBuzzed('c', 3_000);
		buzzers.playerBuzzed('a', 1_000);
		buzzers.playerBuzzed('d', 4_000);
		buzzers.playerBuzzed('b', 2_000);

		expect(get(buzzers).map((entry) => entry.playerId)).toEqual(['a', 'b', 'c', 'd']);
	});

	it('records the buzz time it was given', () => {
		buzzers.playerBuzzed('a', 1_234);

		expect(get(buzzers)[0].buzzerTime).toBe(1_234);
	});

	it('starts the countdown on the first buzz', () => {
		buzzers.playerBuzzed('a', 1_000);

		expect(get(buzzerTimeRemaining)).toBe(5);
	});

	it('counts down once per second', () => {
		buzzers.playerBuzzed('a', 1_000);

		vi.advanceTimersByTime(2_000);

		expect(get(buzzerTimeRemaining)).toBe(3);
	});

	it('stops the countdown when the buzzer is released', () => {
		buzzers.playerBuzzed('a', 1_000);
		buzzers.clearBuzzing();

		expect(get(buzzerTimeRemaining)).toBeNull();
	});

	it('does not keep ticking after a release', () => {
		buzzers.playerBuzzed('a', 1_000);
		buzzers.clearBuzzing();

		vi.advanceTimersByTime(10_000);

		// Regression: the interval survived clearBuzzing and kept firing.
		expect(get(buzzerTimeRemaining)).toBeNull();
	});

	it('runs exactly one countdown across a release and a new buzz', () => {
		buzzers.playerBuzzed('a', 1_000);
		vi.advanceTimersByTime(2_000);

		buzzers.clearBuzzing();
		buzzers.playerBuzzed('b', 2_000);

		// A second stacked interval would double the rate and skip numbers.
		expect(get(buzzerTimeRemaining)).toBe(5);
		vi.advanceTimersByTime(1_000);
		expect(get(buzzerTimeRemaining)).toBe(4);
	});

	it('settles at zero rather than going negative', () => {
		buzzers.playerBuzzed('a', 1_000);

		vi.advanceTimersByTime(30_000);

		expect(get(buzzerTimeRemaining)).toBeNull();
	});
});
