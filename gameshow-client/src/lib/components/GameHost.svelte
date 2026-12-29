<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import type { ClientContext, GameState } from 'gameshow-sdk/client';
	import { untrack } from 'svelte';
	import { games } from '../games.svelte';
	import { session } from '../session.svelte';

	/**
	 * Rahmen für das laufende Spiel. `contain` sorgt dafür, dass ein Spiel nichts
	 * ausserhalb seiner Fläche verdecken kann, auch nicht die Kamera des Gamemasters.
	 */
	let { view, part = 'stage' }: { view: ShowView; part?: 'stage' | 'gamemaster' } = $props();

	const hash = $derived(view.game?.hash ?? '');
	const loaded = $derived(games.ready[hash]);
	const hasView = $derived(view.game?.view != null);
	const listeners = new Set<(state: GameState<unknown>) => void>();
	let failure = $state('');

	const toState = (): GameState<unknown> => ({
		view: view.game!.view,
		teams: view.teams.map((team) => ({ ...team, points: team.gamePoints })),
		people: view.people.filter((person) => person.team),
		turn: view.turn,
		paused: view.paused,
	});

	$effect(() => {
		if (!hasView) return;
		const state = toState();
		listeners.forEach((listener) => listener(state));
	});

	const embed = (current: typeof loaded, currentPart: typeof part) => (element: HTMLElement) =>
		// Neue Stände laufen über `subscribe`. Das Spiel selbst bleibt dafür stehen.
		untrack(() => mount(element, current, currentPart));

	function mount(element: HTMLElement, current: typeof loaded, currentPart: typeof part) {
		const ctx: ClientContext = {
			role: view.role,
			me: view.me,
			subscribe: (listener) => {
				listener(toState());
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
			send: (type, payload) => session.game(type, payload),
			url: (path) =>
				path.startsWith('/spiele/')
					? `${current.base}/${path.split('/').slice(3).join('/')}`
					: `${session.server}${path}`,
			reportPaste: () => {
				if (view.role === 'player') session.report({ kind: 'pasted' });
			},
		};

		try {
			failure = '';
			// Eigener Schattenbaum: Stile der App und des Spiels können sich nicht beissen.
			const box = document.createElement('div');
			const shadow = box.attachShadow({ mode: 'open' });
			shadow.innerHTML = '<style>*{box-sizing:border-box}</style><div class="wurzel"></div>';
			const root = shadow.querySelector<HTMLElement>('.wurzel')!;
			if (currentPart === 'stage') {
				for (const layer of [box, root]) layer.style.height = '100%';
			}
			element.replaceChildren(box);

			const destroy = current.game[currentPart](root, ctx);
			return () => {
				destroy();
				box.remove();
			};
		} catch (error) {
			console.error('Spiel lässt sich nicht anzeigen:', error);
			failure = 'Das Spiel lässt sich nicht anzeigen.';
		}
	}
</script>

{#if loaded && hasView}
	{#key `${hash}-${view.gameNumber}`}
		<div class={['game', part]} {@attach embed(loaded, part)}></div>
	{/key}
	{#if failure}<p class="error">{failure}</p>{/if}
{:else if hash && !loaded}
	<p class="wait muted">Das Spiel wird geladen …</p>
{:else if view.phase === 'game' && view.role === 'player'}
	<p class="wait muted">Du sitzt gerade auf der Bank.</p>
{/if}

<style>
	.game.stage {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		contain: strict;
		container-type: size;
	}
	.wait {
		display: grid;
		place-items: center;
		height: 100%;
		font-size: 1.3rem;
	}
</style>
