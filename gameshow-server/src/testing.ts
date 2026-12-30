import type { Role } from 'gameshow-lib/protocol';
import type { PlayerId, ServerGame, TeamId } from 'gameshow-sdk';
import { readSettings } from 'gameshow-sdk/settings';
import { FakeClock } from './core/Clock';
import type { Library } from './core/library';
import { WAIT_MS } from './core/buzzer';
import { Show } from './core/show';

/** Bibliothek mit genau einem Spiel, ohne Dateien. */
function fakeLibrary(
	game: ServerGame,
	settings: Record<string, unknown>,
	files: Record<string, string>,
): Library {
	const used: Record<string, unknown[]> = {};
	const installed = {
		package: {
			manifest: { id: 'spiel', name: 'Testspiel', version: '1.0.0', files: {} },
			hash: 'hash',
		},
		server: game,
		rules: 'Regel. {Nur im Team.}',
		file: null,
	};

	const read = () => {
		const result = readSettings(game.settings, settings);
		if (!result.problems.length) result.problems.push(...(game.check?.(result.settings) ?? []));
		return result;
	};
	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

	return {
		get: (id: string) => (id === 'spiel' ? installed : undefined),
		byHash: (hash: string) => (hash === 'hash' ? installed : undefined),
		list: () => [{ ...installed.package.manifest, hash: 'hash', teamSizes: game.teamSizes }],
		settings: () => {
			const result = read();
			return {
				fields: game.settings,
				...result,
				used: Object.fromEntries(
					Object.entries(result.settings)
						.filter(([, value]) => Array.isArray(value))
						.map(([key, value]) => [
							key,
							(value as unknown[]).map((item) =>
								(used[key] ?? []).some((entry) => same(entry, item)),
							),
						]),
				),
			};
		},
		markUsed: (_id: string, list: string, item: unknown) => {
			(used[list] ??= []).push(item);
		},
		setUsed: (_id: string, list: string, flags: boolean[]) => {
			used[list] = (read().settings[list] as unknown[]).filter((_, at) => flags[at]);
		},
		readSecret: (_game: unknown, path: string) => {
			const text = files[path] ?? files[path.replace(/^secret\//, '')];
			// Bilder brauchen in Regeltests keinen Inhalt.
			return new TextEncoder().encode(text ?? path);
		},
	} as unknown as Library;
}

/**
 * Spielt ein Spiel mit dem echten Show-Kern durch, ohne Netz und mit einer Uhr,
 * die nur auf Befehl läuft.
 */
export function playtest(
	game: ServerGame,
	options: {
		size?: 1 | 2;
		settings?: Record<string, unknown>;
		files?: Record<string, string>;
		/** Spielt die Testrunde statt des Spiels. */
		practice?: boolean;
	} = {},
) {
	const { size = 1, settings = {}, files = {}, practice = false } = options;
	const clock = new FakeClock();
	const sounds: string[] = [];
	const library = fakeLibrary(game, settings, files);
	const newShow = () =>
		new Show(library, clock, {
			changed: () => {},
			sound: (name) => sounds.push(name),
			dismiss: () => {},
		});

	let show = newShow();
	const names = ['Anna', 'Ben', 'Cem', 'Dana'].slice(0, size * 2);
	// Reihum verteilt: Anna und Cem sind Team Violett, Ben und Dana Team Cyan.
	const people = names.map((name) => show.join(name));
	const ids = people.map(({ id }) => id);
	const [a, b, c, d] = ids;

	show.desk({ do: 'configure', fairplay: 'normal' });
	show.desk({ do: 'startShow' });
	show.desk({ do: 'prepare', game: 'spiel' });
	show.desk({ do: 'startGame', force: true, practice });

	const view = (role: Role, id: PlayerId | null = null) => show.view(role, id);

	return {
		a,
		b,
		c,
		d,
		ids,
		sounds,
		get show() {
			return show;
		},
		violett: 'violett' as TeamId,
		cyan: 'cyan' as TeamId,
		gm: (type: string, payload?: unknown) =>
			show.message({ role: 'gamemaster', id: null }, type, payload),
		send: (id: PlayerId, type: string, payload?: unknown) =>
			show.message({ role: 'player', id }, type, payload),
		/** Buzzert und wartet, bis der Server entschieden hat. */
		buzz: (id: PlayerId) => {
			show.buzz(id);
			clock.advance(WAIT_MS);
		},
		advance: (ms: number) => clock.advance(ms),
		stage: <V = any>() => view('stage').game!.view as V,
		master: <V = any>() => view('gamemaster').game!.view as V,
		player: <V = any>(id: PlayerId) => view('player', id).game!.view as V,
		full: view,
		points: () => view('stage').teams.map((team) => team.gamePoints),
		over: () => view('stage').game?.over ?? null,
		turn: () => view('stage').turn,
		fault: () => view('gamemaster').desk!.fault,
		/** Alle Werte der Experten-Optionen als `{ gruppe: { wert: … } }`. */
		values: (): Record<string, Record<string, any>> =>
			Object.fromEntries(
				show.expert
					.read()
					.map(({ id, values }) => [id, Object.fromEntries(values.map((v) => [v.key, v.value]))]),
			),
		/** Ändert Werte wie der Gamemaster in den Experten-Optionen. */
		set: (group: string, changes: Record<string, unknown>) => {
			const now = show.expert.read().find(({ id }) => id === group)!;
			show.expert.change(
				Object.entries(changes).map(([key, value]) => ({
					group,
					key,
					before: now.values.find((entry) => entry.key === key)?.value,
					value,
				})),
			);
		},
		drop: (id: PlayerId) => show.drop(id),
		rejoin: (id: PlayerId) => show.rejoin(people.find((person) => person.id === id)!.token),
		/** Beendet den Server und startet ihn aus dem gesicherten Stand neu. */
		restart: () => {
			const saved = JSON.parse(JSON.stringify(show.save()));
			clock.cancelAll();
			show = newShow();
			show.restore(saved);
			people.forEach(({ token }) => show.rejoin(token));
			show.desk({ do: 'clock', paused: false });
		},
		/** Alles, was Spieler und Bühne gerade bekommen, als ein Text. */
		leaked: (...viewers: ('stage' | 'players')[]) =>
			JSON.stringify([
				...(viewers.includes('stage') ? [view('stage').game!.view] : []),
				...(viewers.includes('players') ? ids.map((id) => view('player', id).game!.view) : []),
			]),
	};
}
