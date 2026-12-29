#!/usr/bin/env node
// Erzeugt die kurzen Effekte der Spiele selbst, damit keine fremden Rechte daran hängen.
//
//   node gameshow-client/scripts/toene.mjs
import { writeFileSync } from 'node:fs';

const RATE = 32_000;
const { sin, exp, PI, max, min, abs, round } = Math;

/** Immer dieselbe Folge, damit jeder Lauf dieselben Dateien ergibt. */
let seed = 1;
const noise = () => {
	seed = (seed * 16_807) % 2_147_483_647;
	return (seed / 2_147_483_647) * 2 - 1;
};

/** Ton, der nach `at` Sekunden anschlägt und ausklingt. `to` ist die Tonhöhe am Ende. */
const tone =
	(at, hz, decay, volume = 0.5, to = hz) =>
	(t) => {
		const s = t - at;
		if (s < 0) return 0;
		// Die Phase der gleitenden Tonhöhe als Fläche unter der Kurve.
		const phase = to * s + ((hz - to) * (1 - exp(-s * 18))) / 18;
		const attack = min(s / 0.004, 1);
		return volume * attack * exp(-s / decay) * (sin(2 * PI * phase) + 0.25 * sin(4 * PI * phase));
	};
/** Rauschen, `soft` von 0 bis 1 macht es dumpfer. `shape` gibt die Lautstärke über die Zeit. */
const hiss = (soft, shape) => {
	let low = 0;
	let high = 0;
	return (t) => {
		low += (noise() - low) * (1 - (typeof soft === 'function' ? soft(t) : soft));
		high += (low - high) * 0.02;
		return (low - high) * shape(t);
	};
};
const hit = (at, decay, volume) => (t) =>
	t < at ? 0 : volume * min((t - at) / 0.001, 1) * exp(-(t - at) / decay);
/** Schwillt bis `peak` an und fällt bis `end` ab. */
const swell = (peak, end, volume) => (t) =>
	t < peak ? volume * (t / peak) ** 2 : volume * max(1 - (t - peak) / (end - peak), 0) ** 2;

const SOUNDS = {
	// Taste einer Schreibmaschine
	buchstabe: [0.09, [hiss(0.25, hit(0, 0.008, 1.1)), tone(0.002, 190, 0.018, 0.5, 120)]],
	// Karte dreht sich
	karte: [
		0.24,
		[hiss((t) => 0.85 - t * 2, swell(0.09, 0.17, 1.5)), hiss(0.5, hit(0.16, 0.014, 0.9))],
	],
	// Karte kommt auf den Tisch
	legen: [0.28, [tone(0, 230, 0.06, 0.7, 95), hiss(0.6, hit(0, 0.02, 0.8))]],
	// Zwei kurze Töne: abgegeben
	festlegen: [0.4, [tone(0, 660, 0.05, 0.35), tone(0.09, 990, 0.11, 0.4)]],
	// Eine Runde beginnt
	frage: [
		0.75,
		[
			hiss((t) => max(0.92 - t * 1.4, 0.4), swell(0.22, 0.42, 1.2)),
			tone(0.2, 523.25, 0.16, 0.25),
			tone(0.27, 783.99, 0.22, 0.28),
		],
	],
	// Eine Antwort erscheint
	zeigen: [
		0.8,
		[
			tone(0, 392, 0.12, 0.22),
			tone(0.05, 587.33, 0.16, 0.24),
			tone(0.1, 880, 0.24, 0.26),
			tone(0.1, 1760, 0.12, 0.07),
		],
	],
	// Trommelwirbel
	spannung: [
		1.25,
		Array.from({ length: 30 }, (_, i) => {
			const at = i * 0.038;
			const volume = 0.22 + (i / 30) * 0.6;
			const drum = tone(at, 170, 0.03, volume * 0.5, 120);
			const snare = hiss(0.35, hit(at, 0.016, volume));
			return (t) => drum(t) + snare(t);
		}),
	],
	// Ein Punkt von Hand
	punkt: [0.5, [tone(0, 987.77, 0.05, 0.35), tone(0.07, 1318.5, 0.16, 0.4)]],
	// Ein anderes Bild
	szene: [0.6, [hiss((t) => 0.94 - 0.5 * sin(min(t / 0.5, 1) * PI), swell(0.24, 0.56, 1.7))]],
};

for (const [name, [seconds, layers]] of Object.entries(SOUNDS)) {
	const count = round(seconds * RATE);
	const samples = Array.from({ length: count }, (_, i) =>
		layers.reduce((sum, layer) => sum + layer(i / RATE), 0),
	);
	const peak = samples.reduce((top, value) => max(top, abs(value)), 0);
	const data = Buffer.alloc(44 + count * 2);
	data.write('RIFF', 0);
	data.writeUInt32LE(36 + count * 2, 4);
	data.write('WAVEfmt ', 8);
	data.writeUInt32LE(16, 16);
	data.writeUInt16LE(1, 20);
	data.writeUInt16LE(1, 22);
	data.writeUInt32LE(RATE, 24);
	data.writeUInt32LE(RATE * 2, 28);
	data.writeUInt16LE(2, 32);
	data.writeUInt16LE(16, 34);
	data.write('data', 36);
	data.writeUInt32LE(count * 2, 40);
	samples.forEach((value, i) => {
		// Ein kurzes Ausblenden, sonst knackt das Ende.
		const fade = min((count - i) / (0.01 * RATE), 1);
		data.writeInt16LE(round((value / peak) * 0.72 * fade * 32_767), 44 + i * 2);
	});
	writeFileSync(new URL(`../src/lib/toene/${name}.wav`, import.meta.url), data);
	console.log(`${name}.wav`, `${seconds} s`, `${round(data.length / 1024)} KB`);
}
