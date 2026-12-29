import type { SoundName } from 'gameshow-lib/protocol';
import { Howl } from 'howler';
import { recall, remember } from './memory';
import buzz from './toene/buzzer.mp3';
import wrong from './toene/falsch.mp3';
import last from './toene/letzte-sekunde.wav';
import next from './toene/naechstes-spiel.mp3';
import right from './toene/richtig.mp3';
import tick from './toene/sekunde.wav';
import win from './toene/sieg.mp3';

const FILES: Record<SoundName, string> = {
	buzz,
	wrong,
	last,
	next,
	right,
	tick,
	win,
	reveal: tick,
};
const MUSIC = Object.values(
	import.meta.glob<string>('./toene/musik-*.mp3', { eager: true, import: 'default' }),
);

/** Lautstärken dieses Geräts, je 0 bis 1. */
export const volume = $state(recall('lautstaerke', { effects: 0.6, music: 0.25, voices: 1 }, true));

const loaded = new Map<string, Howl>();
let music: Howl | null = null;

export function play(name: SoundName): void {
	const src = FILES[name];
	if (!src) return;
	if (!loaded.has(src)) loaded.set(src, new Howl({ src }));
	const sound = loaded.get(src)!;
	sound.volume(volume.effects);
	sound.play();
}

export function setMusic(on: boolean): void {
	if (!on) {
		const ending = music;
		music = null;
		ending?.fade(ending.volume(), 0, 800);
		setTimeout(() => ending?.unload(), 900);
		return;
	}
	if (music) return;

	const track = new Howl({
		src: MUSIC[Math.floor(Math.random() * MUSIC.length)],
		html5: true,
		volume: volume.music,
		// Danach kommt ein anderer Titel.
		onend: () => {
			if (music !== track) return;
			music = null;
			track.unload();
			setMusic(true);
		},
	});
	music = track;
	track.play();
}

export function applyVolume(): void {
	music?.volume(volume.music);
	remember('lautstaerke', { ...volume }, true);
}
