export type TimerHandle = number;

/**
 * The server's sense of time.
 *
 * Games schedule through this rather than calling setTimeout directly, which
 * buys three things: tests can advance time without waiting, the gamemaster can
 * pause a running show, and every deadline can be handed to clients as an
 * absolute timestamp so nobody runs their own drifting countdown.
 */
export interface Clock {
	/** Milliseconds since the epoch. */
	now(): number;

	/** Absolute timestamp at which something `ms` from now would fire. */
	deadline(ms: number): number;

	/** Schedule work. Returns a handle usable with `cancel`. */
	after(ms: number, callback: () => void): TimerHandle;

	cancel(handle: TimerHandle): void;

	/** Cancel everything currently pending. */
	cancelAll(): void;
}

/**
 * Production clock. Wraps setTimeout and supports pausing: while paused, timers
 * stop counting down and resume with the remaining time they had left.
 */
export class ShowClock implements Clock {
	private nextHandle: TimerHandle = 1;
	private paused = false;

	private readonly timers = new Map<
		TimerHandle,
		{
			callback: () => void;
			/** Wall-clock time this should fire, while running. */
			firesAt: number;
			/** Time left when paused. */
			remaining: number;
			timeout?: ReturnType<typeof setTimeout>;
		}
	>();

	public now(): number {
		return Date.now();
	}

	public deadline(ms: number): number {
		return this.now() + ms;
	}

	public after(ms: number, callback: () => void): TimerHandle {
		const handle = this.nextHandle++;

		const entry = {
			callback,
			firesAt: this.now() + ms,
			remaining: ms,
			timeout: undefined as ReturnType<typeof setTimeout> | undefined,
		};

		this.timers.set(handle, entry);

		if (!this.paused) {
			entry.timeout = setTimeout(() => {
				this.timers.delete(handle);
				callback();
			}, ms);
		}

		return handle;
	}

	public cancel(handle: TimerHandle): void {
		const entry = this.timers.get(handle);

		if (!entry) {
			return;
		}

		if (entry.timeout) {
			clearTimeout(entry.timeout);
		}

		this.timers.delete(handle);
	}

	public cancelAll(): void {
		for (const handle of [...this.timers.keys()]) {
			this.cancel(handle);
		}
	}

	public get isPaused(): boolean {
		return this.paused;
	}

	/** Freeze every pending timer, keeping the time each has left. */
	public pause(): void {
		if (this.paused) {
			return;
		}

		this.paused = true;
		const now = this.now();

		for (const entry of this.timers.values()) {
			if (entry.timeout) {
				clearTimeout(entry.timeout);
				entry.timeout = undefined;
			}
			entry.remaining = Math.max(entry.firesAt - now, 0);
		}
	}

	/** Restart every paused timer with the time it had left. */
	public resume(): void {
		if (!this.paused) {
			return;
		}

		this.paused = false;
		const now = this.now();

		for (const [handle, entry] of this.timers) {
			entry.firesAt = now + entry.remaining;
			entry.timeout = setTimeout(() => {
				this.timers.delete(handle);
				entry.callback();
			}, entry.remaining);
		}
	}
}

/**
 * Deterministic clock for tests. Time only moves when `advance` is called.
 */
export class FakeClock implements Clock {
	private current: number;
	private nextHandle: TimerHandle = 1;
	private readonly timers = new Map<TimerHandle, { firesAt: number; callback: () => void }>();

	constructor(startAt: number = 1_700_000_000_000) {
		this.current = startAt;
	}

	public now(): number {
		return this.current;
	}

	public deadline(ms: number): number {
		return this.current + ms;
	}

	public after(ms: number, callback: () => void): TimerHandle {
		const handle = this.nextHandle++;
		this.timers.set(handle, { firesAt: this.current + ms, callback });
		return handle;
	}

	public cancel(handle: TimerHandle): void {
		this.timers.delete(handle);
	}

	public cancelAll(): void {
		this.timers.clear();
	}

	/** Move time forward, firing anything due, in chronological order. */
	public advance(ms: number): void {
		const target = this.current + ms;

		for (;;) {
			const due = [...this.timers.entries()]
				.filter(([, timer]) => timer.firesAt <= target)
				.sort((a, b) => a[1].firesAt - b[1].firesAt);

			if (due.length === 0) {
				break;
			}

			const [handle, timer] = due[0];
			this.timers.delete(handle);
			this.current = timer.firesAt;
			timer.callback();
		}

		this.current = target;
	}

	public get pendingCount(): number {
		return this.timers.size;
	}
}
