<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import Button from '../../shared/Button.svelte';
	import Desk from '../../shared/Desk.svelte';
	import { number, useGame } from '../../shared/game.svelte';
	import type { View } from '../server';
	import { SIGNS, format } from '../task';

	let { ctx }: { ctx: ClientContext<View> } = $props();
	const game = useGame(() => ctx);
	const view = $derived(game.view);
</script>

<Desk
	title={view.answering && view.step === 'buzzed'
		? `${game.name(view.answering)} hat gebuzzert`
		: view.task
			? `Rechnung ${view.number}`
			: 'Bereit für die erste Rechnung'}
	note={view.step === 'closed'
		? 'Die Zeit ist um.'
		: `Noch ${view.left} ${view.left === 1 ? 'Rechnung' : 'Rechnungen'}, gespielt wird bis ${view.toWin}`}
>
	{#if view.task && view.solution}
		<p>Lösung: <b>{format(view.task, view.solution)} = {number(view.task.target)}</b></p>
	{/if}
	{#if view.step === 'buzzed'}
		<p>
			{game.name(view.answering)} kommt auf
			<b>{view.result === null ? 'nichts, geteilt durch 0' : number(view.result)}</b>, das ist
			{view.right ? 'richtig' : 'falsch'}.
		</p>
	{:else if view.step === 'open'}
		{#each view.drafts ?? [] as { player, ops } (player)}
			<p style="color: {game.color(player)}">
				{game.name(player)}: {ops.map((op) => (op ? SIGNS[op] : '_')).join('  ')}
			</p>
		{/each}
	{/if}
	{#snippet actions()}
		{#if view.step === 'buzzed'}
			<Button kind="main" onclick={() => ctx.send('CHECK')}>Nachrechnen</Button>
		{:else if view.step === 'open' || view.step === 'closed'}
			<Button kind={view.step === 'closed' ? 'main' : 'plain'} onclick={() => ctx.send('SKIP')}>
				Lösung zeigen
			</Button>
		{:else}
			<Button kind="main" disabled={view.step === 'checking'} onclick={() => ctx.send('NEXT')}>
				{view.left ? 'Nächste Rechnung' : 'Spiel beenden, keine Rechnungen mehr'}
			</Button>
		{/if}
	{/snippet}
</Desk>

<style>
	p {
		margin: 0;
		font-size: 1.2rem;
		white-space: pre-wrap;
	}
	b {
		color: #fcd34d;
	}
</style>
