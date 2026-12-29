<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { session } from '../session.svelte';
	import { act, say } from './act.svelte';

	let { view }: { view: ShowView } = $props();
	const desk = $derived(view.desk!);
	let over = $state(false);
	let busy = $state('');

	async function install(files: FileList | null | undefined) {
		for (const file of files ?? []) {
			busy = file.name;
			try {
				const { name, version } = await session.upload('/api/spiele', file);
				say(`${name} ${version} ist installiert.`);
			} catch (error) {
				say(`${file.name}: ${(error as Error).message}`, true);
			}
		}
		busy = '';
	}
</script>

<div class="flow">
	<label
		class={['drop', over && 'over']}
		ondragover={(event) => {
			event.preventDefault();
			over = true;
		}}
		ondragleave={() => (over = false)}
		ondrop={(event) => {
			event.preventDefault();
			over = false;
			void install(event.dataTransfer?.files);
		}}
	>
		<b>{busy ? `${busy} wird geprüft …` : 'Spielpaket hierher ziehen oder auswählen'}</b>
		<span class="muted">Der Server prüft die Signatur und verteilt das Spiel an alle.</span>
		<input
			type="file"
			accept=".gsgame"
			multiple
			onchange={(event) => {
				void install(event.currentTarget.files);
				event.currentTarget.value = '';
			}}
		/>
	</label>
	{#each desk.games as game (game.id)}
		<section class="panel">
			<div class="row">
				<h2>{game.name}</h2>
				<span class="muted"
					>{game.version}, {game.teamSizes.map((n) => `${n} gegen ${n}`).join(' und ')}</span
				>
				<button
					type="button"
					class="small push"
					onclick={() =>
						confirm(`${game.name} entfernen?`) && act({ do: 'removeGame', game: game.id })}
				>
					Entfernen
				</button>
			</div>
			<p>{game.description}</p>
		</section>
	{/each}
</div>

<style>
	.flow {
		display: grid;
		gap: 0.8rem;
	}
	.panel {
		gap: 0.3rem;
	}
	.drop {
		display: grid;
		justify-items: center;
		gap: 0.3rem;
		padding: 2rem 1rem;
		border: 2px dashed #6b5f96;
		border-radius: var(--radius);
		text-align: center;
		cursor: pointer;
	}
	.drop.over,
	.drop:focus-within {
		border-color: var(--gold);
		background: #fcd34d14;
	}
	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
</style>
