<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useDraft } from '../../shared/draft.svelte';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import Outcome from '../../shared/Outcome.svelte';
	import TeamNotes from '../../shared/TeamNotes.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const plays = $derived(ctx.role === 'player' && !!ctx.me && view.step === 'open');
	const typing = $derived(plays && view.phase === 'tip');

	const tip = useDraft(
		() => game.view.mine,
		(text) => ctx.send('TIP', text),
	);
	function type(event: Event & { currentTarget: HTMLInputElement }) {
		const clean = event.currentTarget.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '');
		tip.text = event.currentTarget.value = clean.match(/^-?\d{0,4}/)![0];
	}

	/** Felder links und rechts der Mitte. In der Mitte liegt das gesuchte Jahr. */
	const slots = $derived(
		Array.from({ length: view.max * 2 + 1 }, (_, at) => at - view.max),
	);
	const place = (year: number) =>
		Math.min(Math.max(year - view.year!, -view.max - 1), view.max + 1);
</script>

<Frame title={view.question ?? 'Gleich kommt die erste Frage'}>
	{#if view.step !== 'waiting'}
		<div class="tips">
			{#each game.teams as team (team.id)}
				{const shown = $derived(view.tips.find((entry) => entry.team === team.id))}
				{const mine = $derived(team.id === game.myTeam?.id && plays)}
				<div class={['tip', shown && 'shown', mine && 'mine']} style="--c: {team.color}">
					<span>{game.label(team.id)}</span>
					{#if mine && typing}
						<!-- svelte-ignore a11y_autofocus -->
						<input
							value={tip.text}
							oninput={type}
							inputmode="numeric"
							autocomplete="off"
							autofocus
							aria-label="Euer Jahr"
							placeholder="Jahr"
						/>
					{:else if shown}
						<b>{shown.year}</b>
					{:else if mine && view.mine}
						<b class="own">{view.mine}</b>
					{:else}
						<b class="hidden">{view.given.includes(team.id) ? '• • • •' : 'kein Tipp'}</b>
					{/if}
				</div>
			{/each}
		</div>

		{#if view.phase === 'tip'}
			{#if plays}<div class="notes"><TeamNotes {ctx} {game} /></div>{/if}
		{:else}
			<div class={['bar', view.year !== null && 'known']} style="--n: {slots.length}">
				{#each slots as slot (slot)}
					{const open = $derived(view.phase === 'grow' && Math.abs(slot) <= view.tolerance)}
					<div class={['slot', open && 'open', slot === 0 && 'center']}>
						{#if view.year !== null}
							<small>{view.year + slot}</small>
						{:else}
							{slot === 0 ? '?' : ''}
						{/if}
					</div>
				{/each}
				{#if view.year !== null}
					{#each view.tips as { team, year }, at (team)}
						<i
							class={[at && 'below']}
							style="--c: {game.team(team)?.color}; --at: {place(year) + view.max}"
						>
							{Math.abs(year - view.year) > view.max ? (year < view.year ? '◀ ' : '') : ''}{year}{Math.abs(
								year - view.year,
							) > view.max && year > view.year
								? ' ▶'
								: ''}
						</i>
					{/each}
				{/if}
			</div>
			<div class="tolerance">
				{#if view.phase === 'ready'}
					Tipps stehen fest. Finger auf die Leertaste!
				{:else}
					{#key view.tolerance}<b>± {view.tolerance}</b>{/key}
				{/if}
			</div>
		{/if}
	{/if}
	{#snippet footer()}<Outcome {game} none="Niemand hat gebuzzert" />{/snippet}
</Frame>

<style>
	.tips {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: calc(var(--u) * 4);
		width: calc(var(--u) * 66);
	}
	.tip {
		display: grid;
		gap: 0.3em;
		padding: 0.5em 1em 0.6em;
		border: calc(var(--u) * 0.3) solid color-mix(in srgb, var(--c) 45%, #171426);
		border-radius: 0.7em;
		background: #171426;
		transition: background 0.4s;
	}
	.tip span {
		color: #d9d3f0;
		font-weight: 650;
	}
	.mine {
		border-color: var(--c);
	}
	.shown {
		border-color: var(--c);
		background: var(--c);
	}
	.shown span,
	.shown b {
		color: #0f0d17;
	}
	b,
	input {
		font: 400 calc(var(--u) * 5) / 1.2 var(--font-show);
	}
	.shown b {
		animation: turn 0.55s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.hidden {
		color: #8f86b5;
		font-size: calc(var(--u) * 3);
		line-height: 2;
	}
	.own {
		color: var(--c);
	}
	input {
		width: 100%;
		padding: 0;
		border: 0;
		border-bottom: 3px dashed var(--c);
		background: none;
		color: #fff;
		text-align: center;
		outline: 0;
	}
	input::placeholder {
		color: #6b5f96;
	}
	.notes {
		width: calc(var(--u) * 66);
	}
	.bar {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--n), 1fr);
		gap: 0.3em;
		width: 88%;
		margin: calc(var(--u) * 4.6) 0;
		padding: 0 calc(100% / (var(--n) + 2));
	}
	.slot {
		display: grid;
		place-items: center;
		height: calc(var(--u) * 6);
		border-radius: 0.3em;
		background: #211c35;
		color: #8f86b5;
		font: 400 calc(var(--u) * 3) var(--font-show);
		transition:
			background 0.25s,
			color 0.25s;
	}
	.open {
		background: #fcd34d;
		color: #1a1405;
		animation: grow 0.4s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	.center {
		outline: calc(var(--u) * 0.3) solid #fff;
	}
	.known .center {
		outline-color: #34d399;
		animation: turn 0.6s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	small {
		font-size: calc(var(--u) * 1.9);
		animation: fade 0.5s;
	}
	/* Die Tipps landen über und unter dem Balken. */
	i {
		position: absolute;
		left: calc((var(--at) + 1.5) * 100% / (var(--n) + 2));
		bottom: calc(100% + 0.5em);
		padding: 0.15em 0.7em;
		transform: translateX(-50%);
		border-radius: 0.4em;
		background: var(--c);
		color: #0f0d17;
		font: 400 calc(var(--u) * 2.4) / 1.3 var(--font-show);
		white-space: nowrap;
		animation: land 0.7s 0.35s cubic-bezier(0.3, 1.5, 0.5, 1) backwards;
	}
	.below {
		top: calc(100% + 0.5em);
		bottom: auto;
		animation-delay: 0.6s;
	}
	.tolerance {
		height: calc(var(--u) * 6);
		font-size: calc(var(--u) * 2.6);
		font-weight: 650;
	}
	.tolerance b {
		display: block;
		color: #fcd34d;
		animation: grow 0.4s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	@keyframes grow {
		from {
			transform: scale(0.6);
		}
	}
	@keyframes turn {
		from {
			opacity: 0;
			transform: perspective(30rem) rotateX(-90deg);
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			translate: 0 -1.5em;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
