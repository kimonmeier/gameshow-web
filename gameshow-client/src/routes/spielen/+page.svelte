<script lang="ts">
	import { desktop } from '$lib/desktop';
	import CameraDialog from '$lib/components/CameraDialog.svelte';
	import RoomCamera from '$lib/components/RoomCamera.svelte';
	import Lost from '$lib/components/Lost.svelte';
	import Stage from '$lib/components/Stage.svelte';
	import { session } from '$lib/session.svelte';

	const view = $derived(session.view);
	const me = $derived(view?.people.find((person) => person.id === view.me));
	const myTeam = $derived(view?.teams.find((team) => team.id === me?.team));
	const canBuzz = $derived(
		!!view && view.buzzer.state === 'open' && !!myTeam && !myTeam.locked && !view.paused,
	);
	let typing = $state(false);
	let away = $state(false);

	/** Spiele liegen in einem Schattenbaum, `event.target` wäre dort nur die Hülle. */
	const source = (event: Event) => event.composedPath()[0] ?? null;
	const isField = (element: EventTarget | null) =>
		element instanceof HTMLElement &&
		(element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));

	function keydown(event: KeyboardEvent) {
		const target = source(event);
		if (event.code === 'Escape' && isField(target)) (target as HTMLElement).blur();
		if (event.code !== 'Space' || isField(target)) return;
		// Sonst drückt die Leertaste zusätzlich den zuletzt angeklickten Knopf.
		event.preventDefault();
		if (!event.repeat && canBuzz) session.buzz();
	}

	// Die Desktop-App meldet das Verlassen genau, im Browser ist es eine Annäherung.
	$effect(() => {
		if (desktop) return desktop.onAway((next) => (away = next));
		const check = () =>
			(away = !document.hasFocus() && document.activeElement?.tagName !== 'IFRAME');
		addEventListener('blur', check);
		addEventListener('focus', check);
		return () => {
			removeEventListener('blur', check);
			removeEventListener('focus', check);
		};
	});
	// Gemeldet wird nur während einer Runde, so steht es im Hinweis vor dem Beitritt.
	const reported = $derived(away && !!view?.roundOpen && view.fairplay !== 'relaxed');
	$effect(() => {
		if (session.connection === 'online') session.report({ kind: 'away', away: reported });
	});
	const hidden = $derived(!!view?.roundOpen && view.fairplay !== 'relaxed');
	const strict = $derived(view?.fairplay === 'strict' && !!view.started);
	$effect(() => desktop?.guard(hidden, strict, !!me?.mayStream));
	$effect(() => () => desktop?.guard(false, false, false));

	function leave() {
		if (confirm('Die Show wirklich verlassen? Dein Platz wird frei.')) session.leave();
	}
</script>

<svelte:head><title>Gameshow · {me?.name ?? 'Spieler'}</title></svelte:head>
<svelte:window
	onkeydown={keydown}
	onfocusin={(event) => (typing = isField(source(event)))}
	onfocusout={() => (typing = false)}
/>

{#if view}
	<Stage {view}>
		{#snippet extra()}
			{#if view.buzzer.state === 'open' && myTeam}
				{#if myTeam.locked}
					<span class="hint">Für diese Runde gesperrt</span>
				{:else if typing}
					<span class="hint">Leertaste schreibt gerade.<br />Esc verlässt das Feld</span>
				{:else}
					<span class="hint on">Leertaste buzzert</span>
				{/if}
			{:else if !me?.team}
				<span class="hint">Du sitzt auf der Bank</span>
			{:else if !view.started}
				<span class="hint">Du bist dabei</span>
			{/if}
		{/snippet}
	</Stage>
	{#if view.roomCamera && ['lobby', 'pause'].includes(view.phase)}
		<RoomCamera stream={view.roomCamera} />
	{/if}
	{#if ['lobby', 'pause', 'scores'].includes(view.phase)}
		<div class="corner">
			{#if me?.mayStream}<span class="hint">Du darfst dieses Fenster in Discord streamen</span>{/if}
			{#if !view.started}
				<button type="button" class="small" onclick={leave}>Show verlassen</button>
			{/if}
			{#if me}<CameraDialog stream={me.camera} />{/if}
		</div>
	{/if}
	<Lost {view} />
{/if}

<style>
	.hint {
		padding: 0.4rem 1rem;
		border-radius: 1.2rem;
		background: var(--panel-2);
		color: var(--muted);
		text-align: center;
	}
	.on {
		background: var(--good);
		color: #022c22;
		font-weight: 700;
	}
	.corner {
		display: flex;
		gap: 0.5rem;
		position: fixed;
		top: 1rem;
		left: 1rem;
	}
</style>
