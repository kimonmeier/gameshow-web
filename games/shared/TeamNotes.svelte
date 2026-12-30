<script lang="ts">
	import type { ClientContext } from 'gameshow-sdk/client';
	import { useDraft } from './draft.svelte';
	import type { useGame } from './game.svelte';
	import type { Notes } from './notes';

	/** Das Notizfeld des eigenen Teams. */
	let { ctx, game }: {
		ctx: ClientContext;
		game: ReturnType<typeof useGame<{ notes: Notes }>>;
	} = $props();
	const team = $derived(game.myTeam);
	const partner = $derived(team?.members.find((id) => id !== ctx.me));
	const draft = useDraft(
		() => (game.myTeam && game.view.notes[game.myTeam.id]) ?? '',
		(text) => ctx.send('NOTE', text),
	);
</script>

<label style="--c: {team?.color}">
	{partner ? `Notizen mit ${game.name(partner)}` : 'Deine Notizen'}
	<textarea
		bind:value={draft.text}
		maxlength="300"
		rows="2"
		spellcheck="false"
		placeholder="Die Gegenseite sieht das nicht. Esc verlässt das Feld, dann buzzert die Leertaste."
	></textarea>
</label>

<style>
	label {
		display: grid;
		gap: 0.25em;
		width: 100%;
		font-size: calc(var(--u, 0.65rem) * 1.8);
		font-weight: 650;
		text-align: left;
	}
	textarea {
		width: 100%;
		padding: 0.4em 0.7em;
		border: 2px solid color-mix(in srgb, var(--c) 60%, #171426);
		border-radius: 0.5em;
		background: #171426;
		color: #fff;
		font: 500 1em/1.35 var(--font-ui);
		resize: none;
	}
	textarea:focus {
		border-color: var(--c);
		outline: 0;
	}
	textarea::placeholder {
		color: #8f86b5;
	}
</style>
