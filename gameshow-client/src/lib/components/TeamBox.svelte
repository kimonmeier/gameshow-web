<script lang="ts">
	import type { ShowView, TeamView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import CameraView from './CameraView.svelte';

	let { view, team, right = false }: { view: ShowView; team: TeamView; right?: boolean } = $props();

	const members = $derived(view.people.filter((person) => person.team === team.id));
	const playing = $derived(view.phase === 'game');
	const goal = $derived(playing ? (view.game?.goal ?? null) : null);
	/** Leuchtet auf: Wer antwortet oder am Zug ist. */
	const active = $derived(view.buzzer.by ?? view.turn);
	const waiting = $derived(!!active && !members.some((person) => person.id === active));
</script>

<section
	class={['team', right && 'right', waiting && 'waiting']}
	style="--c: {team.color}; --people: {Math.max(members.length, 1)}"
	aria-label={labelOf(view, team.id)}
>
	<div class="cameras">
		{#each members as person (person.id)}
			<div class={['person', person.id === active && 'active']}>
				<CameraView
					name={person.name}
					stream={person.camera}
					status={person.cameraStatus}
					connected={person.connected}
					covered={!person.cameraShown}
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
		{#if goal}
			<span
				class="goal"
				role="img"
				aria-label="{team.gamePoints} von {goal} Punkten"
				title="Punkte zum Sieg"
			>
				<!-- Bei Gleichstand am Ziel geht es in manchen Spielen darüber hinaus. -->
				{#each { length: Math.max(goal, team.gamePoints) }, at (at)}
					<i class={[at < team.gamePoints && 'won']}></i>
				{/each}
			</span>
		{:else}
			<span title={playing ? 'Punkte im Spiel' : 'Punkte in der Show'}>
				{#key playing ? team.gamePoints : team.showPoints}
					<em>{playing ? team.gamePoints : team.showPoints}</em>
				{/key}
			</span>
		{/if}
	</footer>
</section>

<style>
	/* Jede Kamera ist genau `--cam` breit und 16:9. Name und Punkte kommen darunter dazu. */
	.team {
		--border: 3px;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		box-sizing: border-box;
		width: calc(var(--cam) * var(--across, var(--people)) + 2 * var(--border));
		overflow: hidden;
		border: var(--border) solid var(--c);
		border-radius: 1.1rem;
		box-shadow: 0 0 34px -10px var(--c);
		transition: opacity 0.3s;
	}
	.waiting {
		opacity: 0.55;
	}
	.cameras {
		display: flex;
		flex-direction: var(--stack, row);
	}
	.right .cameras {
		flex-direction: var(--stack, row-reverse);
	}
	.person {
		position: relative;
		flex: none;
		width: var(--cam);
		aspect-ratio: 16 / 9;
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
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 1rem;
		padding: 0.1rem 1rem;
		background: var(--c);
		color: #0f0d17;
		font-size: var(--label, clamp(1.1rem, 2.6vh, 1.7rem));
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
	.goal {
		display: flex;
		gap: 0.2em;
		box-sizing: border-box;
		max-width: 100%;
		margin: 0.15em -0.4em 0.25em;
		padding: 0.2em 0.3em;
		border-radius: 1em;
		background: #0f0d17d9;
	}
	.goal i {
		flex: 0 1 1em;
		width: 1em;
		min-width: 0;
		aspect-ratio: 1;
		box-sizing: border-box;
		border: 2px solid #ffffff59;
		border-radius: 50%;
	}
	.goal .won {
		border-color: #4ade80;
		background: #4ade80;
		box-shadow: 0 0 0.5em #4ade80aa;
		animation: bump 0.4s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	@keyframes bump {
		from {
			transform: scale(1.9);
		}
	}
</style>
