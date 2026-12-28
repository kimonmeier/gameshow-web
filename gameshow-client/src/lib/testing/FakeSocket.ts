import type { AppSocket } from '$services/GameManager';

/**
 * Stands in for the socket.io client. Tests push server events at a manager
 * with `receive(...)` and read back whatever the manager emitted.
 */
export class FakeSocket {
	private readonly handlers = new Map<string, (...args: any[]) => void>();
	public readonly emitted: { event: string; args: unknown[] }[] = [];

	public on(event: string, handler: (...args: any[]) => void): this {
		this.handlers.set(event, handler);
		return this;
	}

	public emit(event: string, ...args: unknown[]): this {
		this.emitted.push({ event, args });
		return this;
	}

	/** Simulate the server sending an event to this client. */
	public receive(event: string, ...args: unknown[]): void {
		const handler = this.handlers.get(event);

		if (!handler) {
			throw new Error(
				`No handler for "${event}". Registered: ${[...this.handlers.keys()].join(', ')}`,
			);
		}

		handler(...args);
	}

	public asAppSocket(): AppSocket {
		return this as unknown as AppSocket;
	}
}
