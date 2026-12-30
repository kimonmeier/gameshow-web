<script lang="ts">
	import { own, startCamera } from '$lib/camera.svelte';
	import CameraDialog from '$lib/components/CameraDialog.svelte';
	import Countdown from '$lib/components/Countdown.svelte';
	import GamemasterCamera from '$lib/components/GamemasterCamera.svelte';
	import Lost from '$lib/components/Lost.svelte';
	import { notice } from '$lib/desk/act.svelte';
	import ExpertTab from '$lib/desk/ExpertTab.svelte';
	import FairplayTab from '$lib/desk/FairplayTab.svelte';
	import GameTab from '$lib/desk/GameTab.svelte';
	import LibraryTab from '$lib/desk/LibraryTab.svelte';
	import People from '$lib/desk/People.svelte';
	import ShowTab from '$lib/desk/ShowTab.svelte';
	import SoundTab from '$lib/desk/SoundTab.svelte';
	import TeamsTab from '$lib/desk/TeamsTab.svelte';
	import TransferTab from '$lib/desk/TransferTab.svelte';
	import { isTeamPlay } from 'gameshow-sdk/label';
	import { session } from '$lib/session.svelte';

	const view = $derived(session.view);
	const desk = $derived(view?.desk);
	const TABS = $derived([
		['show', 'Show'],
		['teams', view && isTeamPlay(view.teams) ? 'Teams' : 'Spieler'],
		['fairplay', 'Fairplay'],
		['sound', 'Ton und Buzzer'],
		['library', 'Bibliothek'],
		['transfer', 'Import und Export'],
		['expert', 'Experten-Optionen'],
	] as const);
	let tab = $state('show');
	const game = $derived(desk?.games.find(({ id }) => tab === `game-${id}`));
	const alarm = $derived(!!desk && Object.values(desk.status).some(({ light }) => light === 'red'));
	const title = $derived(game?.name ?? TABS.find(([id]) => id === tab)?.[1] ?? 'Show');
</script>

<svelte:head><title>Gameshow · Gamemaster</title></svelte:head>

{#if view && desk}
	<div class="desk">
		<nav>
			<div class="camera"><GamemasterCamera {view} /></div>
			{#if own.status === 'failed'}
				<p class="error">Deine Kamera sendet nicht.</p>
				<button type="button" class="small" onclick={() => startCamera(view.gamemaster.camera)}>
					Erneut versuchen
				</button>
			{:else if own.status === 'live' || view.gamemaster.link}
				<p class="live">Du bist im Bild</p>
			{:else}
				<p class="muted">{own.status === 'starting' ? 'Kamera startet …' : 'Ohne Kamera'}</p>
			{/if}
			{#if !view.gamemaster.link}<CameraDialog stream={view.gamemaster.camera} />{/if}
			{#each TABS as [id, label] (id)}
				<button type="button" class={[tab === id && 'on']} onclick={() => (tab = id)}>
					{label}{#if id === 'fairplay' && alarm}<i title="Hinschauen"></i>{/if}
				</button>
			{/each}
			<h3 class="muted">Spiele</h3>
			{#each desk.games as { id, name } (id)}
				<button
					type="button"
					class={[tab === `game-${id}` && 'on']}
					onclick={() => (tab = `game-${id}`)}
				>
					{name}
				</button>
			{/each}
		</nav>
		<main>
			<header>
				<h1>{title}</h1>
				<Countdown {view} />
			</header>
			{#if game}
				{#key game.id}<GameTab {game} />{/key}
			{:else if tab === 'teams'}<TeamsTab {view} />
			{:else if tab === 'fairplay'}<FairplayTab {view} />
			{:else if tab === 'sound'}<SoundTab {view} />
			{:else if tab === 'library'}<LibraryTab {view} />
			{:else if tab === 'transfer'}<TransferTab {view} />
			{:else if tab === 'expert'}<ExpertTab {view} />
			{:else}<ShowTab {view} />{/if}
		</main>
		<div class="side"><People {view} /></div>
	</div>
	{#if notice.text}
		<div class={['toast', notice.bad && 'bad']} role="status">{notice.text}</div>
	{/if}
	<Lost {view} />
{/if}

<style>
	.desk {
		display: grid;
		grid-template-columns: 14rem minmax(0, 1fr) 17rem;
		height: 100vh;
	}
	nav,
	.side {
		overflow-y: auto;
		padding: 1rem;
		background: #13101f;
	}
	nav {
		display: grid;
		/* Lange Spielnamen brechen um, statt Spalte und Kamera zu verbreitern. */
		grid-template-columns: minmax(0, 1fr);
		gap: 0.15rem;
		align-content: start;
	}
	nav button:not(.small) {
		padding-inline: 0.6rem;
		overflow-wrap: anywhere;
		justify-content: start;
		background: none;
		font-weight: 500;
		text-align: left;
	}
	nav button.on {
		background: var(--panel-2);
		font-weight: 700;
	}
	nav h3 {
		margin: 0.9rem 0 0.2rem 0.6rem;
		font-size: 0.9rem;
	}
	nav p {
		margin: 0.4rem 0 0.8rem;
		font-size: 0.9rem;
		text-align: center;
	}
	/* Bleibt auch beim Scrollen im Bild. */
	.camera {
		position: sticky;
		top: 0;
		z-index: 1;
		margin-bottom: 0.6rem;
		aspect-ratio: 16 / 9;
		border-radius: 1.1rem;
		box-shadow: 0 0 0 0.6rem #13101f;
	}
	.live {
		color: var(--gold);
	}
	i {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		background: var(--bad);
	}
	main {
		overflow-y: auto;
		padding: 1.2rem 1.5rem 3rem;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 4.6rem;
	}
	h1 {
		font: 400 2.1rem/1.1 var(--font-show);
	}
	.toast {
		position: fixed;
		/* Über der Leiste der Experten-Optionen. */
		bottom: 5.5rem;
		left: 50%;
		z-index: 5;
		max-width: min(40rem, 90vw);
		padding: 0.7rem 1.3rem;
		transform: translateX(-50%);
		border-radius: 0.8rem;
		background: var(--good);
		color: #022c22;
		font-weight: 650;
	}
	.toast.bad {
		background: var(--bad);
		color: #3f0713;
	}
	@media (max-width: 1100px) {
		.desk {
			grid-template-columns: 11rem minmax(0, 1fr) 14rem;
		}
	}
</style>
