export const OPS = ['+', '-', '*', '/'] as const;
export type Op = (typeof OPS)[number];
/** Zeichen fürs Bild. */
export const SIGNS: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

export interface Task {
	numbers: number[];
	/** Klammern als erste und letzte Zahl, nie verschachtelt. */
	groups: [first: number, last: number][];
	solution: Op[];
	target: number;
}
type Terms = Pick<Task, 'numbers' | 'groups'>;
export type Level = 1 | 2 | 3;

const apply = (a: number, op: Op, b: number) =>
	op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b;

/** Punkt vor Strich, sonst von links nach rechts. `onStep` sieht jedes Zwischenergebnis. */
function chain(numbers: number[], ops: Op[], onStep: (value: number) => void): number {
	const sums = [numbers[0]];
	const signs: Op[] = [];
	ops.forEach((op, i) => {
		if (op === '*' || op === '/') {
			sums.push(apply(sums.pop()!, op, numbers[i + 1]));
			onStep(sums.at(-1)!);
		} else {
			signs.push(op);
			sums.push(numbers[i + 1]);
		}
	});
	return sums.reduce((sum, next, i) => {
		const value = apply(sum, signs[i - 1], next);
		onStep(value);
		return value;
	});
}

/** Teilen durch null ergibt keine endliche Zahl. */
export function calculate(
	{ numbers, groups }: Terms,
	ops: Op[],
	onStep: (value: number) => void = () => {},
): number {
	const values: number[] = [];
	const between: Op[] = [];
	for (let i = 0; i < numbers.length; i++) {
		if (i > 0) between.push(ops[i - 1]);
		const last = groups.find(([first]) => first === i)?.[1] ?? i;
		values.push(chain(numbers.slice(i, last + 1), ops.slice(i, last), onStep));
		i = last;
	}
	return chain(values, between, onStep);
}

/** Mit Spielraum, weil 7 ÷ 3 × 3 am Computer nicht genau 7 ergibt. */
export const fits = (task: Task, ops: Op[]) => Math.abs(calculate(task, ops) - task.target) < 1e-9;

const combinations = (length: number): Op[][] =>
	length === 0 ? [[]] : combinations(length - 1).flatMap((ops) => OPS.map((op) => [...ops, op]));

/** Je schwerer, desto mehr Zahlen und Zeichen. `pick(n)` liefert 0 bis n − 1. */
const LEVELS = {
	1: { terms: 3, low: 1, high: 9, ops: ['+', '-'], groups: [[], [[0, 1]]] },
	2: { terms: 3, low: 2, high: 12, ops: OPS, groups: [[], [], [[0, 1]], [[1, 2]]] },
	3: {
		terms: 4,
		low: 2,
		high: 12,
		ops: OPS,
		groups: [
			[],
			[[0, 1]],
			[[1, 2]],
			[[2, 3]],
			[
				[0, 1],
				[2, 3],
			],
		],
	},
} satisfies Record<
	Level,
	{ terms: number; low: number; high: number; ops: readonly Op[]; groups: Task['groups'][] }
>;

/** Eine Rechnung, die mit ganzen Zahlen im Kopf aufgeht und die man kaum erraten kann. */
export function createTask(level: Level, pick: (count: number) => number): Task {
	const { terms, low, high, ops, groups } = LEVELS[level];
	for (;;) {
		const numbers = Array.from({ length: terms }, () => low + pick(high - low + 1));
		const solution = numbers.slice(1).map((): Op => ops[pick(ops.length)]);
		const task: Task = { numbers, groups: groups[pick(groups.length)], solution, target: 0 };
		let clean = true;
		task.target = calculate(task, solution, (value) => {
			clean &&= Number.isInteger(value) && value >= 0;
		});
		if (!clean || task.target < 1 || task.target > 200) continue;
		if (level > 1 && !solution.some((op) => op === '*' || op === '/')) continue;
		if (combinations(terms - 1).filter((guess) => fits(task, guess)).length <= 3) return task;
	}
}

/** `(9 × 8) + 6` als Text, ohne Zeichen mit Lücken. */
export const format = ({ numbers, groups }: Terms, ops: (Op | null)[]) =>
	numbers
		.map((number, i) => {
			const open = groups.some(([first]) => first === i) ? '(' : '';
			const close = groups.some(([, last]) => last === i) ? ')' : '';
			const op = ops[i];
			return open + number + close + (i < ops.length ? ` ${op ? SIGNS[op] : '_'} ` : '');
		})
		.join('');

/** Liest eine Rechnung, wie der Gamemaster sie tippt, oder wirft einen Fehler. */
export function parse(text: string): Task {
	const wrong = () => new Error('Die Rechnung braucht die Form (9 × 8) + 6, mit 2 bis 5 Zahlen.');
	const clean = text
		.replace(/\s/g, '')
		.replace(/[−–]/g, '-')
		.replace(/[×x·]/gi, '*')
		.replace(/[÷:]/g, '/');
	const tokens = clean.match(/\d+|[-+*/()]/g) ?? [];
	const numbers: number[] = [];
	const solution: Op[] = [];
	const groups: Task['groups'] = [];
	let open: number | null = null;
	let needsNumber = true;
	for (const token of tokens) {
		if (/\d/.test(token) && needsNumber) {
			numbers.push(Number(token));
			needsNumber = false;
		} else if (token === '(' && needsNumber && open === null) {
			open = numbers.length;
		} else if (token === ')' && !needsNumber && open !== null && open < numbers.length - 1) {
			groups.push([open, numbers.length - 1]);
			open = null;
		} else if (OPS.includes(token as Op) && !needsNumber) {
			solution.push(token as Op);
			needsNumber = true;
		} else throw wrong();
	}
	const complete = tokens.join('') === clean && !needsNumber && open === null;
	if (!complete || numbers.length < 2 || numbers.length > 5) throw wrong();
	const target = calculate({ numbers, groups }, solution);
	if (!Number.isInteger(target)) throw new Error('Das Ergebnis muss eine ganze Zahl sein.');
	return { numbers, groups, solution, target };
}
