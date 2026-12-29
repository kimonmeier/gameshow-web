<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Buzzed from '../../shared/Buzzed.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const canPick = $derived(
		ctx.role === 'player' &&
			view.open &&
			view.mode === 'question' &&
			view.mine === null &&
			!game.paused,
	);
</script>

<div class="wrap">
	<h1>
		{#if view.mode === 'waiting'}
			Gleich kommt das erste Land
		{:else if view.mode === 'duel'}
			{view.country ?? 'Gleichstand! Wer kennt diese Flagge?'}
		{:else}
			{view.country}
		{/if}
	</h1>
	{#if view.flags.length}
		<div class={['flags', view.flags.length === 1 && 'one']}>
			{#each view.flags as flag, at (flag)}
				<button
					class={[
						view.mine === at && 'mine',
						!view.open && view.correct === at && 'right',
						!view.open && view.mode === 'question' && view.correct !== at && 'dim',
					]}
					type="button"
					disabled={!canPick}
					aria-label="Flagge {at + 1}"
					onclick={() => ctx.send('PICK', at)}
				>
					<img src={ctx.url(flag)} alt="" />
					<span class="names">
						{#each view.picks?.filter((pick) => pick.flag === at) ?? [] as { player } (player)}
							<i style="--c: {game.color(player)}">{game.name(player)}</i>
						{/each}
					</span>
				</button>
			{/each}
		</div>
	{/if}
	<div class="info">
		{#if view.answering}
			<Buzzed name={game.name(view.answering)} color={game.color(view.answering)} />
		{:else if view.mode === 'question' && view.open}
			{#each game.people as person (person.id)}
				<span
					class={['tag', view.picked.includes(person.id) && 'done']}
					style="--c: {game.color(person.id)}"
				>
					{person.name}
				</span>
			{/each}
		{:else if view.mode === 'question'}
			<span class="muted">Frage {view.number} von {view.total}</span>
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) 3.5rem;
		gap: 0.8rem;
		width: 100%;
		height: 100%;
		text-align: center;
	}
	h1 {
		margin: 0;
		font: 400 clamp(1.7rem, 8cqh, 4.2rem) / 1.1 var(--font-show);
	}
	.flags {
		--h: min(calc((100cqh - 10.5rem) / 2), 27cqw * 0.75);
		display: grid;
		grid-template-columns: repeat(3, auto);
		place-content: center;
		gap: 1.2rem;
		min-height: 0;
	}
	.one {
		--h: min(calc(100cqh - 13rem), 50cqw);
		grid-template-columns: auto;
	}
	button {
		position: relative;
		height: var(--h);
		aspect-ratio: 4 / 3;
		padding: 0;
		border: 0;
		border-radius: 0.8rem;
		background: none;
		outline: 4px solid transparent;
		outline-offset: 3px;
		transition:
			opacity 0.3s,
			transform 0.15s;
	}
	button:enabled {
		cursor: pointer;
	}
	button:enabled:hover {
		transform: scale(1.03);
	}
	button:focus-visible,
	.mine {
		outline-color: #fcd34d;
	}
	.right {
		outline-color: #34d399;
	}
	.dim {
		opacity: 0.35;
	}
	img {
		width: 100%;
		height: 100%;
		border-radius: 0.8rem;
		object-fit: cover;
		box-shadow: 0 6px 24px #0008;
	}
	.names {
		position: absolute;
		inset: auto 0 -0.7rem;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.3rem;
	}
	i,
	.tag {
		padding: 0.15rem 0.8rem;
		border-radius: 1rem;
		font-style: normal;
		font-weight: 700;
	}
	i {
		background: var(--c);
		color: #0f0d17;
	}
	.info {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.7rem;
		font-size: 1.2rem;
	}
	.tag {
		border: 2px solid var(--c);
		opacity: 0.55;
	}
	.done {
		background: var(--c);
		color: #0f0d17;
		opacity: 1;
	}
	.muted {
		color: var(--muted);
	}
</style>
