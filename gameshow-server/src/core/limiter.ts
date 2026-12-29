/** Zählt Fehlversuche pro Adresse und sperrt nach zu vielen. */
export class Limiter {
	private readonly failures = new Map<string, number[]>();

	constructor(
		private readonly max = 10,
		private readonly windowMs = 60_000,
		private readonly now = Date.now,
	) {}

	private recent(key: string): number[] {
		const recent = (this.failures.get(key) ?? []).filter((at) => this.now() - at < this.windowMs);
		if (recent.length) this.failures.set(key, recent);
		else this.failures.delete(key);
		return recent;
	}

	blocked = (key: string) => this.recent(key).length >= this.max;

	fail(key: string): void {
		this.failures.set(key, [...this.recent(key), this.now()]);
	}
}
