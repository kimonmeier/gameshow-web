import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeClock, ShowClock } from './Clock';

describe('FakeClock', () => {
	it('does not fire anything until time advances', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		clock.after(1_000, fired);

		expect(fired).not.toHaveBeenCalled();
	});

	it('fires a timer once its time is reached', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		clock.advance(1_000);

		expect(fired).toHaveBeenCalledTimes(1);
	});

	it('does not fire early', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		clock.advance(999);

		expect(fired).not.toHaveBeenCalled();
	});

	it('fires timers in chronological order', () => {
		const clock = new FakeClock();
		const order: string[] = [];

		clock.after(300, () => order.push('third'));
		clock.after(100, () => order.push('first'));
		clock.after(200, () => order.push('second'));

		clock.advance(500);

		expect(order).toEqual(['first', 'second', 'third']);
	});

	it('fires timers scheduled from inside a timer', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		clock.after(100, () => clock.after(100, fired));
		clock.advance(200);

		expect(fired).toHaveBeenCalledTimes(1);
	});

	it('does not fire a cancelled timer', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		const handle = clock.after(100, fired);
		clock.cancel(handle);
		clock.advance(1_000);

		expect(fired).not.toHaveBeenCalled();
	});

	it('reports deadlines as absolute timestamps', () => {
		const clock = new FakeClock(1_000);

		expect(clock.deadline(500)).toBe(1_500);
	});

	it('moves now() forward as time advances', () => {
		const clock = new FakeClock(1_000);

		clock.advance(250);

		expect(clock.now()).toBe(1_250);
	});

	it('drops everything on cancelAll', () => {
		const clock = new FakeClock();
		const fired = vi.fn();

		clock.after(100, fired);
		clock.after(200, fired);
		clock.cancelAll();
		clock.advance(1_000);

		expect(fired).not.toHaveBeenCalled();
		expect(clock.pendingCount).toBe(0);
	});
});

describe('ShowClock', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('fires after the requested delay', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		vi.advanceTimersByTime(1_000);

		expect(fired).toHaveBeenCalledTimes(1);
	});

	it('holds timers while paused', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		vi.advanceTimersByTime(400);
		clock.pause();

		vi.advanceTimersByTime(10_000);

		expect(fired, 'a paused show must not advance').not.toHaveBeenCalled();
	});

	it('resumes with the time that was left, not the full delay', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		vi.advanceTimersByTime(400);
		clock.pause();
		vi.advanceTimersByTime(5_000);
		clock.resume();

		vi.advanceTimersByTime(599);
		expect(fired).not.toHaveBeenCalled();

		vi.advanceTimersByTime(1);
		expect(fired).toHaveBeenCalledTimes(1);
	});

	it('reports its paused state', () => {
		const clock = new ShowClock();

		expect(clock.isPaused).toBe(false);
		clock.pause();
		expect(clock.isPaused).toBe(true);
		clock.resume();
		expect(clock.isPaused).toBe(false);
	});

	it('ignores a double pause', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		clock.after(1_000, fired);
		vi.advanceTimersByTime(400);
		clock.pause();
		clock.pause();
		clock.resume();

		vi.advanceTimersByTime(600);

		expect(fired).toHaveBeenCalledTimes(1);
	});

	it('can cancel a timer while paused', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		const handle = clock.after(1_000, fired);
		clock.pause();
		clock.cancel(handle);
		clock.resume();
		vi.advanceTimersByTime(5_000);

		expect(fired).not.toHaveBeenCalled();
	});

	it('schedules new timers normally after a resume', () => {
		const clock = new ShowClock();
		const fired = vi.fn();

		clock.pause();
		clock.resume();
		clock.after(100, fired);
		vi.advanceTimersByTime(100);

		expect(fired).toHaveBeenCalledTimes(1);
	});
});
