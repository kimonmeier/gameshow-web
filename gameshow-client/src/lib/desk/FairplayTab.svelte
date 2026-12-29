<script lang="ts">
	import { viewUrl } from 'gameshow-lib/camera';
	import type { FairplayLevel, ShowView, SignalKind } from 'gameshow-lib/protocol';
	import { nameOf } from '../people';
	import { act } from './act.svelte';

	let { view }: { view: ShowView } = $props();
	const desk = $derived(view.desk!);
	const LEVELS: Record<FairplayLevel, [string, string]> = {
		relaxed: ['Locker', 'Lösungen sind geschützt, Meldungen gibt es keine.'],
		normal: ['Normal', 'Dazu Meldungen, und alle brauchen eine Kamera.'],
		strict: ['Streng', 'Dazu Vollbild und eine Raumkamera mit dem Handy.'],
	};
	const TEXT: Record<SignalKind, [string, string]> = {
		'left-window': ['hat das Fenster verlassen', 'Harmlos wäre eine Windows-Meldung oder ein Anruf.'],
		'too-fast': ['hat schneller als 0,1 Sekunden gebuzzert', 'Harmlos wäre eine Reaktion auf den Buchstaben davor.'],
		pasted: ['wollte Text einfügen', 'Harmlos wäre Gewohnheit.'],
		'camera-off': ['war ohne Kamerabild', 'Harmlos wäre eine schlechte Leitung.'],
		'connection-jump': ['hatte beim Buzz eine viel langsamere Leitung', 'Harmlos wäre ein schwaches WLAN.'],
	};
	const LIGHTS = { green: 'unauffällig', yellow: 'eine Meldung', red: 'hinschauen' };
	const seated = $derived(view.people.filter((person) => person.team));
</script>

<div class="flow">
	<section class="panel">
		<h2>Stufe</h2>
		<div class="levels">
			{#each Object.entries(LEVELS) as [value, [label, text]] (value)}
				<label class={[view.fairplay === value && 'chosen']}>
					<input
						type="radio"
						name="level"
						{value}
						checked={view.fairplay === value}
						disabled={view.started}
						onchange={() => act({ do: 'configure', fairplay: value as FairplayLevel })}
					/>
					<b>{label}</b><span class="muted">{text}</span>
				</label>
			{/each}
		</div>
		{#if view.started}<p class="muted">Die Stufe gilt für die ganze Show.</p>{/if}
	</section>

	{#if view.fairplay !== 'relaxed'}
		<section class="panel">
			<h2>Discord-Stream</h2>
			<p class="muted">
				In verdeckten Runden bleibt das Spielfenster für jede Aufnahme unsichtbar. Wem du es
				erlaubst, der kann es in Discord streamen. Wer den Stream schaut, sieht dann auch die
				Eingaben dieser Person.
			</p>
			{#each seated as person (person.id)}
				<label class="stream">
					<input
						type="checkbox"
						checked={person.mayStream}
						onchange={(e) =>
							act({ do: 'allowStream', player: person.id, on: e.currentTarget.checked })}
					/>
					<b>{person.name}</b> darf den Bildschirm streamen
				</label>
			{:else}
				<p class="muted">Noch niemand sitzt in einem Team.</p>
			{/each}
		</section>
		<section class="panel">
			<div class="row">
				<h2>Diese Runde</h2>
				{#if desk.canRepeat}
					<button type="button" class="push" onclick={() => act({ do: 'repeatRound' })}>
						Runde wiederholen
					</button>
				{/if}
			</div>
			<p class="muted">Rot heisst hinschauen, nicht schuldig. Die App bestraft nie von selbst.</p>
			<ul class="lights">
				{#each seated as person (person.id)}
					{const status = $derived(desk.status[person.id])}
					<li>
						<i class={status.light}></i>
						<b>{person.name}</b>
						<span class="muted">
							{status.away ? 'gerade nicht im Spielfenster' : LIGHTS[status.light]}
						</span>
						{#if view.fairplay === 'strict'}
							<iframe
								title="Raumkamera von {person.name}"
								src={viewUrl(status.roomCamera, true)}
							></iframe>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
		<section class="panel">
			<h2>Verlauf</h2>
			{#each [...desk.signals].reverse() as signal (signal.id)}
				<p>
					<span class="muted">Runde {signal.round}, {new Date(signal.at).toLocaleTimeString('de-CH')}:</span>
					<b>{nameOf(view, signal.player)}</b>
					{TEXT[signal.kind][0]}{signal.ms ? `, ${(signal.ms / 1000).toFixed(1).replace('.', ',')} Sekunden` : ''}.
					<span class="muted">{TEXT[signal.kind][1]}</span>
				</p>
			{:else}
				<p class="muted">Keine Meldungen in diesem Spiel.</p>
			{/each}
		</section>
	{/if}
</div>

<style>
	.flow {
		display: grid;
		gap: 1rem;
	}
	.levels {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
		gap: 0.6rem;
	}
	.levels label {
		display: grid;
		padding: 0.8rem 1rem;
		border: 2px solid var(--line);
		border-radius: 0.8rem;
		cursor: pointer;
	}
	.levels label:focus-within {
		outline: 3px solid var(--gold);
	}
	.levels input {
		position: absolute;
		opacity: 0;
	}
	.levels .chosen {
		border-color: var(--violet);
		background: #a855f722;
	}
	.stream {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.lights {
		display: grid;
		gap: 0.6rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.7rem;
	}
	i {
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 50%;
		background: var(--good);
	}
	i.yellow {
		background: var(--gold);
	}
	i.red {
		background: var(--bad);
		box-shadow: 0 0 14px var(--bad);
	}
	iframe {
		flex-basis: 20rem;
		aspect-ratio: 16 / 9;
		border: 0;
		border-radius: 0.6rem;
		background: #0b0912;
	}
</style>
