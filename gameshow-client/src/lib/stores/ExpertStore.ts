import { writable } from 'svelte/store';

const STORAGE_KEY = 'gameshow.expertMode';

/**
 * Reads the flag defensively.
 *
 * This runs at module load, so anything thrown here takes the whole app down.
 * A browser with storage disabled exposes a localStorage object whose methods
 * throw or are missing, which is not the same as it being undefined.
 */
function readInitial(): boolean {
	try {
		return globalThis.localStorage?.getItem(STORAGE_KEY) === 'true';
	} catch {
		return false;
	}
}

function createExpertMode() {
	const { subscribe, set, update } = writable<boolean>(readInitial());

	/** Persist so a moderator who turned it on keeps it across a refresh. */
	function persist(value: boolean): boolean {
		try {
			globalThis.localStorage?.setItem(STORAGE_KEY, String(value));
		} catch {
			// Storage disabled or full: expert mode still works for this session.
		}

		return value;
	}

	return {
		subscribe,
		set: (value: boolean) => set(persist(value)),
		toggle: () => update((value) => persist(!value))
	};
}

/**
 * Unlocks the manual override tools in the gamemaster panel.
 *
 * These bypass the normal show flow on purpose, so they stay hidden until a
 * moderator deliberately asks for them.
 */
export const expertMode = createExpertMode();

/** One event seen on the socket, for the expert event log. */
export type LoggedEvent = {
	id: number;
	at: number;
	direction: 'in' | 'out';
	event: string;
	args: unknown[];
};

const MAX_LOG_ENTRIES = 200;
let nextId = 1;

function createEventLog() {
	const { subscribe, set, update } = writable<LoggedEvent[]>([]);

	return {
		subscribe,
		record: (direction: 'in' | 'out', event: string, args: unknown[]) =>
			update((entries) => {
				const next = [{ id: nextId++, at: Date.now(), direction, event, args }, ...entries];
				return next.length > MAX_LOG_ENTRIES ? next.slice(0, MAX_LOG_ENTRIES) : next;
			}),
		clear: () => set([])
	};
}

/** Rolling buffer of socket traffic. Only populated while expert mode is on. */
export const eventLog = createEventLog();
