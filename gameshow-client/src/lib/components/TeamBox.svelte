<script lang="ts">
	import type { ShowView, TeamView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import CameraView from './CameraView.svelte';

	let { view, team, right = false }: { view: ShowView; team: TeamView; right?: boolean } = $props();

	const members = $derived(view.people.filter((person) => person.team === team.id));
	const playing = $derived(view.phase === 'game');
	/** Leuchtet auf: Wer antwortet oder am Zug ist. */
	const active = $derived(view.buzzer.by ?? view.turn);
	const waiting = $derived(!!active && !members.some((person) => person.id === active));
</script>

<section
	class={['team', right && 'right', waiting && 'waiting']}
	style="--c: {team.color}"
	aria-label={team.name}
>
	<div class="cameras">
		{#each members as person (person.id)}
			<div class={['person', person.id === active && 'active']}>
				<CameraView
					name={person.name}
					stream={person.camera}
					status={person.cameraStatus}
					connected={person.connected}
					silent={person.id === view.me || !view.appAudio}
					muted={view.muted.includes(person.id)}
				/>
			</div>
		{:else}
			<div class="person empty">Noch niemand</div>
		{/each}
	</div>
	<footer>
		<b>{labelOf(view, team.id)}</b>
		<span title={playing ? 'Punkte im Spiel' : 'Punkte in der Show'}>
			{#key playing ? team.gamePoints : team.showPoints}
				<em>{playing ? team.gamePoints : team.showPoints}</em>
			{/key}
		</span>
	</footer>
</section>

<style>
	.team {
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		height: 100%;
		min-width: 0;
		overflow: hidden;
		border: 3px solid var(--c);
		border-radius: 1.1rem;
		box-shadow: 0 0 34px -10px var(--c);
		transition: opacity 0.3s;
	}
	.waiting {
		opacity: 0.55;
	}
	.cameras {
		display: flex;
		min-height: 0;
	}
	.right .cameras {
		flex-direction: row-reverse;
	}
	.person {
		position: relative;
		flex: 1;
		min-width: 0;
	}
	.active::after {
		content: '';
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 0 4px var(--gold);
		pointer-events: none;
	}
	.empty {
		display: grid;
		place-items: center;
		color: var(--muted);
	}
	footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.1rem 1rem;
		background: var(--c);
		color: #0f0d17;
		font-size: clamp(1.1rem, 2.6vh, 1.7rem);
	}
	.right footer {
		flex-direction: row-reverse;
	}
	b {
		overflow: hidden;
		font: 400 1em/1.5 var(--font-show);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	em {
		display: inline-block;
		font: 400 1.25em/1.2 var(--font-show);
		animation: bump 0.4s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	@keyframes bump {
		from {
			transform: scale(1.9);
		}
	}
</style>
