import type { SoundName } from 'gameshow-lib/protocol';
import { Howl } from 'howler';
import { recall, remember } from './memory';
import letter from './toene/buchstabe.wav';
import buzz from './toene/buzzer.mp3';
import wrong from './toene/falsch.mp3';
import lock from './toene/festlegen.wav';
import question from './toene/frage.wav';
import flip from './toene/karte.wav';
import last from './toene/letzte-sekunde.wav';
import place from './toene/legen.wav';
import next from './toene/naechstes-spiel.mp3';
import point from './toene/punkt.wav';
import right from './toene/richtig.mp3';
import tick from './toene/sekunde.wav';
import win from './toene/sieg.mp3';
import suspense from './toene/spannung.wav';
import screen from './toene/szene.wav';
import reveal from './toene/zeigen.wav';

const FILES: Record<SoundName, string> = {
	buzz,
	wrong,
	last,
	next,
	right,
	tick,
	win,
	reveal,
	question,
	letter,
	flip,
	place,
	lock,
	suspense,
	point,
	screen,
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
