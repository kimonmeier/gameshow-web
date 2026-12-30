import { mount, unmount, type Component } from 'svelte';
import { API_VERSION, type Person, type PlayerId, type Team } from './index';

export { API_VERSION };
export type { Person, PlayerId, Team, TeamId, Location } from './client-types';

export interface GameState<V> {
	/** Was `view()` auf dem Server für diesen Betrachter ergeben hat. */
	view: V;
	teams: (Team & { points: number })[];
	people: Person[];
	/** Wer am Zug ist. */
	turn: PlayerId | null;
	paused: boolean;
}

export interface ClientContext<V = any> {
	readonly role: 'stage' | 'player' | 'gamemaster';
	readonly me: PlayerId | null;
	/** Aktueller Stand, ruft bei jeder Änderung `listener` auf. */
	subscribe(listener: (state: GameState<V>) => void): () => void;
	send(type: string, payload?: unknown): void;
	/** Macht aus einer Adresse vom Server eine, die der Browser laden kann. */
	url(path: string): string;
	/** Lautstärke der Effekte auf diesem Gerät, 0 bis 1. Für Töne, die das Spiel selbst erzeugt. */
	readonly volume: number;
	/** Meldet Einfügen in ein Antwortfeld ans Fairplay. */
	reportPaste(): void;
}

/** Baut die Ansicht ins Element ein und gibt die Aufräumfunktion zurück. */
export type Mount = (target: HTMLElement, ctx: ClientContext) => () => void;

export interface ClientGame {
	apiVersion: typeof API_VERSION;
	/**
	 * Die Ansicht bekommt das ganze Fenster. Darüber liegen die Kameras: der
	 * Gamemaster oben in der Mitte, die Kandidaten in den unteren
	 * Ecken (`--side` breit und `--corner` hoch). Oben rechts sitzt die Uhr.
	 */
	tall?: boolean;
	/** Bühne und Spieler. */
	stage: Mount;
	/** Bedienung für den Gamemaster. */
	gamemaster: Mount;
}

/** Macht aus einer Svelte-Komponente mit der Eigenschaft `ctx` eine Ansicht. */
export const view =
	(component: Component<{ ctx: ClientContext<any> }>): Mount =>
	(target, ctx) => {
		const instance = mount(component, { target, props: { ctx } });
		return () => void unmount(instance);
	};
