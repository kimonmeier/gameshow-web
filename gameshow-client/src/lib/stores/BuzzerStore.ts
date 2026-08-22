import type { BuzzerInfo } from '$lib/models/Buzzer';
import { get, writable, type Readable } from 'svelte/store';
import {
	buzzerLastSecondSound,
	buzzerSecondsSound,
	buzzerSound,
	buzzerSoundPlayed
} from './AudioStore';

/** Seconds on the clock once someone buzzes. */
const BUZZER_SECONDS = 5;

interface BuzzerStore extends Readable<BuzzerInfo[]> {
	clearBuzzing: () => void;
	playerBuzzed: (playerId: string, time: number) => void;
}

function createBuzzerStore(): BuzzerStore {
	const { subscribe, set } = writable<BuzzerInfo[]>([]);

	let countdown: ReturnType<typeof setInterval> | undefined;

	function stopCountdown(): void {
		if (countdown) {
			clearInterval(countdown);
			countdown = undefined;
		}

		buzzerTimeRemaining.set(null);
	}

	const createTimeInterval = () => {
		// Releasing the buzzer mid-countdown used to leave the old interval
		// running, so a second buzz stacked another one on top of it.
		stopCountdown();
		buzzerTimeRemaining.set(BUZZER_SECONDS);

		countdown = setInterval(() => {
			const remainingTime = get(buzzerTimeRemaining);

			if (remainingTime == null) {
				stopCountdown();
				return;
			}

			get(buzzerSecondsSound).stop();
			get(buzzerLastSecondSound).stop();

			if (remainingTime >= 2) {
				get(buzzerSecondsSound).play();
			} else if (remainingTime == 1) {
				get(buzzerLastSecondSound).play();
			}

			if (remainingTime == 0) {
				stopCountdown();
				return;
			}

			buzzerTimeRemaining.set(remainingTime - 1);
		}, 1000);
	};

	return {
		subscribe,
		clearBuzzing: () => {
			stopCountdown();
			buzzerSoundPlayed.set(false);
			set([]);
		},
		playerBuzzed: (playerId: string, time: number) => {
			const entries = [...get({ subscribe }), { playerId, buzzerTime: time, isLocked: false }];

			// Earliest buzz first. The old comparator took a single argument and
			// returned a timestamp, so it never actually ordered anything - the
			// leaderboard could hand the trophy to the slowest player.
			entries.sort((a, b) => a.buzzerTime - b.buzzerTime);

			set(entries);

			if (get(buzzerSoundPlayed)) {
				return;
			}

			buzzerSoundPlayed.set(true);
			get(buzzerSound).play();

			createTimeInterval();
		}
	};
}

export const buzzers = createBuzzerStore();
export const isBuzzerLocked = writable<boolean>(false);
export const buzzerTimeRemaining = writable<number | null>(null);
