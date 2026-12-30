/** Punkte einer Linie hintereinander: x, y, x, y, … */
export type Line = number[];

/** Dreht um 180 Grad, das Bild bleibt gleich gross. */
export const flip = (lines: Line[], width: number, height: number): Line[] =>
	lines.map((line) => line.map((value, at) => (at % 2 ? height : width) - value));

export function lengthOf(line: Line): number {
	let sum = 0;
	for (let at = 2; at < line.length; at += 2) {
		sum += Math.hypot(line[at] - line[at - 2], line[at + 1] - line[at - 1]);
	}
	return sum;
}

/** Der Anfang der Linien, zusammen so lang wie angegeben. Das letzte Stück endet mittendrin. */
export function cut(lines: Line[], length: number): Line[] {
	const result: Line[] = [];
	let left = length;
	for (const line of lines) {
		if (left <= 0) break;
		const part = line.slice(0, 2);
		for (let at = 2; at < line.length && left > 0; at += 2) {
			const [x, y] = [line[at - 2], line[at - 1]];
			const step = Math.hypot(line[at] - x, line[at + 1] - y);
			const share = step > left ? left / step : 1;
			part.push(
				Number((x + (line[at] - x) * share).toFixed(1)),
				Number((y + (line[at + 1] - y) * share).toFixed(1)),
			);
			left -= step;
		}
		result.push(part);
	}
	return result;
}
