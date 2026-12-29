<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import { session } from '../session.svelte';

	let { view }: { view: ShowView } = $props();
	const partner = $derived.by(() => {
		const me = view.people.find((person) => person.id === view.me);
		return view.people.find((person) => person.team && person.team === me?.team && person !== me);
	});
</script>

{#if session.connection === 'lost'}
	<div class="veil">
		<div class="panel" role="alertdialog" aria-labelledby="lost">
			<h2 id="lost">Verbindung unterbrochen</h2>
			<p>
				Die App verbindet sich von selbst wieder.
				{#if view.role === 'player'}
					Dein Platz bleibt reserviert{partner && view.phase === 'game'
						? `, ${partner.name} spielt solange allein weiter`
						: ''}.
				{/if}
			</p>
			<div class="row">
				<button type="button" class="main" onclick={() => session.retry()}>Jetzt versuchen</button>
				<button type="button" onclick={() => session.close()}>Zur Startseite</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.veil {
		position: fixed;
		inset: 0;
		z-index: 10;
		display: grid;
		place-items: center;
		background: #0f0d17d0;
	}
	.panel {
		max-width: 28rem;
	}
</style>
