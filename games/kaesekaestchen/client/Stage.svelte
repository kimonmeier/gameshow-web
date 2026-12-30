<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Chip from '../../shared/Chip.svelte';
	import Frame from '../../shared/Frame.svelte';
	import { useGame } from '../../shared/game.svelte';
	import type { View } from '../server';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
	const { size } = $derived(view);
	const color = (id?: string | null) => game.teams.find((team) => team.id === id)?.color;
	const active = $derived(game.teamOf(game.turn));
	const mine = $derived(
		view.step === 'play' && !view.late && !game.paused && !!active && game.myTeam?.id === active.id,
	);
	const count = (id: string) => view.boxes.filter((box) => box === id).length;
	const title = $derived(
		view.step === 'waiting'
			? 'Gleich geht es los'
			: view.winner
				? `${game.label(view.winner)} gewinnt die Runde`
				: `Runde ${view.number}: Wer holt mehr Kästchen?`,
	);

	/** Ein Kästchen ist 100 breit, die Punkte sitzen auf den Ecken. */
	const place = (at: number) => {
		const flat = size * (size + 1);
		return at < flat
			? { x: (at % size) * 100, y: Math.floor(at / size) * 100, dx: 100, dy: 0 }
			: {
					x: ((at - flat) % (size + 1)) * 100,
					y: Math.floor((at - flat) / (size + 1)) * 100,
					dx: 0,
					dy: 100,
				};
	};
</script>

<Frame {title}>
	{#if view.lines.length}
		<div class="table">
			{#each game.teams as team, side (team.id)}
				<div class={['score', side ? 'right' : 'left']} style="--c: {team.color}">
					{#key count(team.id)}<b>{count(team.id)}</b>{/key}
					<small>Kästchen</small>
				</div>
			{/each}
			{#key view.number}
				<svg
					viewBox="-14 -14 {size * 100 + 28} {size * 100 + 28}"
					role="group"
					aria-label="Spielfeld"
					style="--active: {active?.color ?? '#8f86b5'}"
				>
					{#each view.boxes as box, at (at)}
						{#if box}
							<rect
								class={['box', view.winner && box === view.winner && 'won']}
								style="--at: {at}"
								x={(at % size) * 100 + 7}
								y={Math.floor(at / size) * 100 + 7}
								width="86"
								height="86"
								rx="12"
								fill={color(box)}
							/>
						{/if}
					{/each}
					{#each view.lines as line, at (at)}
						{const { x, y, dx, dy } = $derived(place(at))}
						{#if line}
							<line
								class={['drawn', at === view.last && 'last']}
								x1={x}
								y1={y}
								x2={x + dx}
								y2={y + dy}
								pathLength="1"
								stroke={color(line)}
							/>
						{:else}
							<line class="open" x1={x} y1={y} x2={x + dx} y2={y + dy} />
							{#if at === view.hint}
								<line class="hint" x1={x} y1={y} x2={x + dx} y2={y + dy} />
							{/if}
							{#if mine}
								<!-- Breiter als die Linie, damit man sie gut trifft. -->
								<line
									class="hit"
									role="button"
									tabindex="-1"
									aria-label="Linie {at + 1}"
									x1={x + dx * 0.14}
									y1={y + dy * 0.14}
									x2={x + dx * 0.86}
									y2={y + dy * 0.86}
									onclick={() => ctx.send('LINE', at)}
									onkeydown={(event) => event.key === 'Enter' && ctx.send('LINE', at)}
								/>
							{/if}
						{/if}
					{/each}
					{#each { length: (size + 1) ** 2 }, at}
						<circle
							style="--at: {at}"
							cx={(at % (size + 1)) * 100}
							cy={Math.floor(at / (size + 1)) * 100}
							r="8"
						/>
					{/each}
				</svg>
			{/key}
		</div>
	{/if}

	{#snippet footer()}
		<div>
			{#if view.winner}
				<Chip color={color(view.winner)}>Punkt für {game.label(view.winner)}</Chip>
			{:else if view.step === 'ready'}
				<Chip color={color(view.starter)}>{game.label(view.starter)} beginnt</Chip>
			{:else if view.step === 'play'}
				{#key game.turn}
					<Chip color={game.color(game.turn)}>{game.name(game.turn)} ist dran</Chip>
				{/key}
				{#if view.late}<Chip>Zeit um</Chip>{/if}
			{:else if view.step === 'decided'}
				<Chip drums={view.drums}>Die Runde ist entschieden</Chip>
			{/if}
		</div>
	{/snippet}
</Frame>

<style>
	.table {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: calc(var(--u) * 3);
		width: 100%;
	}
	svg {
		grid-area: 1 / 2;
		width: calc(var(--u) * 44);
		height: calc(var(--u) * 44);
	}
	.score {
		display: grid;
		justify-self: end;
		color: var(--c);
	}
	.score.right {
		grid-area: 1 / 3;
		justify-self: start;
	}
	.score.left {
		grid-area: 1 / 1;
	}
	.score b {
		font: 400 calc(var(--u) * 9) / 1 var(--font-show);
		animation: count 0.45s cubic-bezier(0.2, 1.8, 0.4, 1);
	}
	.score small {
		font-size: calc(var(--u) * 1.8);
	}
	line {
		stroke-linecap: round;
	}
	.open {
		stroke: #3b3358;
		stroke-width: 5;
		stroke-dasharray: 2 12;
	}
	.hit {
		stroke: transparent;
		stroke-width: 44;
		cursor: pointer;
		outline: none;
		transition: stroke 0.12s;
	}
	.hit:hover {
		stroke: color-mix(in srgb, var(--active) 55%, transparent);
		stroke-width: 14;
	}
	/* Der Vorschlag darf dem Klick nicht im Weg sein. */
	.hint {
		stroke: #fcd34d;
		stroke-width: 11;
		stroke-dasharray: 16 18;
		pointer-events: none;
		animation: march 0.6s linear infinite;
	}
	.drawn {
		stroke-width: 12;
		stroke-dasharray: 1;
		animation: draw 0.3s ease-out;
	}
	.last {
		filter: drop-shadow(0 0 9px #fff9);
	}
	.box {
		opacity: 0.85;
		transform-box: fill-box;
		transform-origin: center;
		animation: fill 0.5s 0.12s cubic-bezier(0.2, 1.6, 0.4, 1) backwards;
	}
	.won {
		animation: cheer 0.7s calc(var(--at) * 35ms) cubic-bezier(0.2, 1.5, 0.4, 1) 2;
	}
	circle {
		fill: #ece9f7;
		transform-box: fill-box;
		transform-origin: center;
		pointer-events: none;
		animation: dot 0.4s calc(var(--at) * 14ms) cubic-bezier(0.2, 1.8, 0.4, 1) backwards;
	}
	@keyframes count {
		from {
			transform: scale(1.7);
		}
	}
	@keyframes march {
		to {
			stroke-dashoffset: -34;
		}
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
	}
	@keyframes fill {
		from {
			opacity: 0;
			transform: scale(0.2) rotate(-25deg);
		}
	}
	@keyframes cheer {
		40% {
			transform: scale(1.14) rotate(5deg);
		}
	}
	@keyframes dot {
		from {
			transform: scale(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		* {
			animation: none !important;
		}
	}
</style>
