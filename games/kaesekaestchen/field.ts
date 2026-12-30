/** Linien eines Felds mit `size` mal `size` Kästchen: zuerst alle waagrechten, dann alle senkrechten. */
export const lineCount = (size: number) => 2 * size * (size + 1);

export const horizontal = (size: number, row: number, column: number) => row * size + column;
export const vertical = (size: number, row: number, column: number) =>
	size * (size + 1) + row * (size + 1) + column;

/** Die vier Linien um ein Kästchen. */
export function around(size: number, box: number) {
	const row = Math.floor(box / size);
	const column = box % size;
	return [
		horizontal(size, row, column),
		horizontal(size, row + 1, column),
		vertical(size, row, column),
		vertical(size, row, column + 1),
	];
}
