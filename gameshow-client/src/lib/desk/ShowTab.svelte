<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import GameHost from '../components/GameHost.svelte';
	import Verdict from '../components/Verdict.svelte';
	import { labelOf } from '../people';
	import { session } from '../session.svelte';
	import { act } from './act.svelte';

	let { view }: { view: ShowView } = $props();
	const desk = $derived(view.desk!);
	let chosen = $state('');
	const winner = $derived(view.game?.over ? labelOf(view, view.game.over.winner) : '');

	async function reset() {
		if (confirm('Show beenden? Punkte und Meldungen werden gelöscht, die Spieler bleiben.')) {
			await act({ do: 'resetShow' });
		}
	}
</script>

<div class="flow">
	{#if desk.fault}
		<section class="panel fault" role="alert">
			<h2>Das Spiel hat einen Fehler und steht</h2>
			<p>{desk.fault}</p>
			<div class="row">
				<button type="button" onclick={() => act({ do: 'clock', paused: false })}
					>Weiterspielen</button
				>
				<button type="button" class="bad" onclick={() => act({ do: 'abortGame' })}>
					Ohne Wertung abbrechen
				</button>
			</div>
		</section>
	{/if}

	{#if view.phase === 'game' && view.game}
		<section class="panel">
			{#if view.game.practice}
				<div class="row practice">
					<b>Testrunde</b>
					<span class="muted">Zeig den Ablauf in Ruhe. Punkte zählen nicht.</span>
				</div>
			{/if}
			{#if view.game.over && view.game.practice}
				<h2>Die Testrunde ist vorbei</h2>
				<p class="muted">Sind alle Fragen geklärt? Dann geht es jetzt richtig los.</p>
				<div class="row">
					<button type="button" class="main" onclick={() => act({ do: 'startGame', force: true })}>
						Spiel starten
					</button>
					<button
						type="button"
						onclick={() => act({ do: 'startGame', force: true, practice: true })}
					>
						Testrunde nochmals
					</button>
				</div>
			{:else if view.game.over}
				<h2>
					{winner
						? `${winner} hat ${view.game.name} gewonnen`
						: `${view.game.name} endet unentschieden`}
				</h2>
				<p class="muted">
					Die Bühne zeigt noch das letzte Bild. Zeig den Sieger, wenn du bereit bist.
				</p>
				<div class="row">
					<button type="button" class="main" onclick={() => act({ do: 'showResult' })}>
						Sieger zeigen
					</button>
				</div>
			{:else}
				<GameHost {view} part="gamemaster" />
			{/if}
		</section>
		<div class="row">
			<button type="button" onclick={() => act({ do: 'clock', paused: !view.paused })}>
				{view.paused ? 'Uhr weiterlaufen lassen' : 'Uhr anhalten'}
			</button>
			{#if desk.canRepeat}
				<button type="button" onclick={() => act({ do: 'repeatRound' })}>Runde wiederholen</button>
			{/if}
			{#if view.game.practice}
				<button type="button" class="push" onclick={() => act({ do: 'endPractice' })}>
					Zurück zu den Regeln
				</button>
			{:else}
				<button
					type="button"
					class="push"
					disabled={!!view.game.over}
					onclick={() => confirm('Mit dem jetzigen Stand beenden?') && act({ do: 'endGame' })}
				>
					Spiel beenden
				</button>
				<button
					type="button"
					onclick={() => confirm('Ohne Wertung abbrechen?') && act({ do: 'abortGame' })}
				>
					Abbrechen
				</button>
			{/if}
		</div>
		<section class="preview" aria-label="Vorschau">
			<p class="muted">Das sehen gerade alle, ohne Lösungen.</p>
			<div><GameHost {view} /><Verdict /></div>
		</section>
	{:else if view.phase === 'rules' && view.game}
		<section class="panel">
			<h2>{view.game.name}: Lies die Regeln vor</h2>
			<p class="read">{desk.rulesText}</p>
			{#each desk.blockers as blocker (blocker)}<p class="warn">{blocker}</p>{/each}
			<div class="row">
				{#if desk.canPractice}
					<button
						type="button"
						onclick={() => act({ do: 'startGame', force: true, practice: true })}
					>
						Testrunde spielen
					</button>
				{/if}
				{#if desk.blockers.length}
					<button type="button" onclick={() => act({ do: 'startGame', force: true })}>
						Trotzdem starten
					</button>
				{:else}
					<button type="button" class="main" onclick={() => act({ do: 'startGame' })}>
						Spiel starten
					</button>
				{/if}
				<button type="button" class="push" onclick={() => act({ do: 'abortGame' })}>
					Anderes Spiel
				</button>
			</div>
		</section>
	{:else}
		{#if !view.started}
			<section class="panel">
				<h2>Show vorbereiten</h2>
				{#if session.localAddresses.length}
					<p>
						Der Server läuft auf diesem PC. Die anderen geben diese Adresse ein:
						<b>{session.localAddresses.join(' oder ')}</b>
					</p>
				{/if}
				<div class="codes">
					<div>
						<span class="muted">Beitrittscode für die Spieler</span>
						<b>{desk.joinCode}</b>
						<button type="button" class="small" onclick={() => act({ do: 'newJoinCode' })}>
							Neuer Code
						</button>
					</div>
					<div>
						<span class="muted">Schlüssel für die Bühne</span>
						<code>{desk.stageKey}</code>
						<button
							type="button"
							class="small"
							onclick={() => navigator.clipboard.writeText(desk.stageKey)}
						>
							Kopieren
						</button>
					</div>
				</div>
				<div class="grid">
					<label>
						Punkte zum Sieg
						<input
							type="number"
							min="1"
							max="200"
							value={view.targetPoints}
							onchange={(e) =>
								act({ do: 'configure', targetPoints: Number(e.currentTarget.value) })}
						/>
					</label>
					<label>
						Wertung
						<select
							value={view.scoring}
							onchange={(e) => act({ do: 'configure', scoring: e.currentTarget.value as 'single' })}
						>
							<option value="ascending">Spiel 1 zählt 1, Spiel 2 zählt 2 …</option>
							<option value="single">Jedes Spiel zählt 1 Punkt</option>
						</select>
					</label>
					<label>
						Dein Name im Bild
						<input
							value={view.gamemaster.name}
							maxlength="40"
							onchange={(e) => act({ do: 'configure', gamemasterName: e.currentTarget.value })}
						/>
					</label>
					<label>
						Twitch-Kanal für den Chat
						<input
							value={view.twitch}
							placeholder="ohne @"
							onchange={(e) => act({ do: 'configure', twitch: e.currentTarget.value })}
						/>
					</label>
					<label class="wide">
						Eigener vdo.ninja-Link statt der Kamera der App
						<input
							value={view.gamemaster.link ?? ''}
							placeholder="Nur nötig, wenn dein Bild aus OBS kommt"
							onchange={(e) =>
								act({ do: 'configure', gamemasterLink: e.currentTarget.value || null })}
						/>
					</label>
				</div>
				<div>
					<button type="button" class="main" onclick={() => act({ do: 'startShow' })}>
						Show starten
					</button>
				</div>
			</section>
		{/if}

		<section class="panel">
			<h2>{view.phase === 'winner' ? 'Die Show ist entschieden' : 'Nächstes Spiel'}</h2>
			<div class="games">
				{#each desk.games as game (game.id)}
					<label class={[chosen === game.id && 'chosen']}>
						<input type="radio" name="game" value={game.id} bind:group={chosen} />
						<b>{game.name}</b>
						<span class="muted">{game.description}</span>
					</label>
				{/each}
			</div>
			<div class="row">
				<button
					type="button"
					class="main"
					disabled={!chosen}
					onclick={() => act({ do: 'prepare', game: chosen })}
				>
					Regeln zeigen
				</button>
				{#if view.started}
					{#if view.phase !== 'winner' && view.teams.some((team) => team.showPoints >= view.targetPoints)}
						<button type="button" onclick={() => act({ do: 'screen', phase: 'winner' })}>
							Gesamtsieg zeigen
						</button>
					{/if}
					<button type="button" onclick={() => act({ do: 'screen', phase: 'scores' })}>
						Punktestand zeigen
					</button>
					<button type="button" onclick={() => act({ do: 'screen', phase: 'pause' })}>Pause</button>
					<button type="button" class="push" onclick={reset}>Show beenden</button>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.flow {
		display: grid;
		gap: 1rem;
	}
	.fault {
		border-color: var(--bad);
	}
	.read {
		max-width: 46rem;
		font-size: 1.35rem;
		line-height: 1.65;
	}
	.practice b {
		padding: 0.2rem 0.8rem;
		border-radius: 2rem;
		background: var(--gold);
		color: #1a1405;
	}
	.warn {
		color: var(--gold);
	}
	.codes,
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
		gap: 1rem;
	}
	.codes div {
		display: grid;
		justify-items: start;
		gap: 0.3rem;
	}
	.codes b {
		color: var(--gold);
		font-size: 2rem;
		letter-spacing: 0.15em;
		line-height: 1.2;
	}
	code {
		overflow-wrap: anywhere;
		font-size: 0.95rem;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.games {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
		gap: 0.6rem;
	}
	.games label {
		display: grid;
		padding: 0.8rem 1rem;
		border: 2px solid var(--line);
		border-radius: 0.8rem;
		cursor: pointer;
	}
	.games label:focus-within {
		outline: 3px solid var(--gold);
	}
	.games input {
		position: absolute;
		opacity: 0;
	}
	.games .chosen {
		border-color: var(--violet);
		background: #a855f722;
	}
	.games span {
		font-size: 0.92rem;
	}
	.preview p {
		margin-bottom: 0.5rem;
		font-size: 0.9rem;
	}
	.preview div {
		position: relative;
		overflow: hidden;
		height: 24rem;
		padding: 1rem;
		border: 1px dashed var(--line);
		border-radius: var(--radius);
	}
</style>
