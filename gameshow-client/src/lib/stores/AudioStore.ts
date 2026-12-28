import { Sound } from '$lib/components/sounds/Sound';
import { writable } from 'svelte/store';

export const buzzerSound = writable<Sound>();
export const buzzerSecondsSound = writable<Sound>();
export const buzzerLastSecondSound = writable<Sound>();
export const buzzerSoundPlayed = writable<boolean>(false);

export const buzzerSoundVolume = writable<number>(0.3);
export const buzzerSecondsVolume = writable<number>(0.5);

export const nextGameSound = writable<Sound>();
export const nextGameSoundVolume = writable<number>(0.4);

export const levelUpSound = writable<Sound>();
export const levelUpSoundVolume = writable<number>(0.1);

export const answerRightSound = writable<Sound>();
export const answerWrongSound = writable<Sound>();

export const answerSoundVolume = writable<number>(0.3);

export const ingameSound1 = writable<Sound>();
export const ingameSound2 = writable<Sound>();
export const ingameSound3 = writable<Sound>();
export const ingameSound4 = writable<Sound>();
export const ingameSound5 = writable<Sound>();

export const ingameSoundVolume = writable<number>(0.2);
