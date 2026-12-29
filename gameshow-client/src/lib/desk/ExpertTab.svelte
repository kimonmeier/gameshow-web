<script lang="ts">
	import type { ShowView, ValueState } from 'gameshow-lib/protocol';
	import { session } from '../session.svelte';
	import { act, say } from './act.svelte';
	import ValueInput from './ValueInput.svelte';

	/** Jeder Wert des Servers, falls einmal etwas falsch steht. */
	let { view }: { view: ShowView } = $props();
	const REFRESH_MS = 1_000;

	let current = $state.raw<ValueState | null>(null);
	/** Geändert, aber noch nicht übernommen. `before` ist der Wert, der beim Ändern dastand. */
	let drafts = $state.raw<Record<string, { before: unknown; value: unknown }>>({});
	let search = $state('');
	let busy = $state(false);
	/** Von Hand auf- oder zugeklappte Gruppen. */
	let opened = $state<Record<string, boolean>>({});

	const load = () => session.wire?.emit('values', (next) => (current = next));
	$effect(() => {
		load();
		const timer = setInterval(load, REFRESH_MS);
		return () => clearInterval(timer);
	});

	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	const without = (id: string) =>
		Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== id));
	const count = $derived(Object.keys(drafts).length);
	const groups = $derived(
		(current?.groups ?? [])
			.map((group) => ({
				...group,
				values: group.values.filter(({ label }) =>
					`${group.title} ${label}`.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de')),
				),
			}))
			.filter(({ values }) => values.length > 0),
	);

	function edit(id: string, seen: unknown, value: unknown) {
		const before = drafts[id] ? drafts[id].before : seen;
		drafts = same(before, value) ? without(id) : { ...drafts, [id]: { before, value } };
	}

	async function send(run: (reply: (result: { ok: boolean; error?: string }) => void) => void) {
		if (session.connection !== 'online') return say('Keine Verbindung.', true);
		busy = true;
		const result = await new Promise<{ ok: boolean; error?: string }>(run);
		busy = false;
		if (!result.ok) say(result.error ?? 'Das ging nicht.', true);
		load();
		return result.ok;
	}
	async function apply() {
		const changes = Object.entries(drafts).map(([id, draft]) => {
			const [group, key] = id.split('/');
			return { group, key, ...draft };
		});
		if (await send((reply) => session.wire.emit('setValues', changes, reply))) {
			drafts = {};
			say('Übernommen.');
		}
	}
	async function undo() {
		if (await send((reply) => session.wire.emit('undoValues', reply))) say('Zurückgenommen.');
	}
</script>

<div class="flow">
	<section class="panel note">
		<p>
			Hier änderst du direkt, was der Server gespeichert hat. Andere Werte ziehen nicht automatisch
			nach. Halte während eines Spiels zuerst die Uhr an. <b>Achtung:</b> Auch Lösungen stehen hier.
		</p>
		<div class="row">
			<button type="button" onclick={() => act({ do: 'clock', paused: !view.paused })}>
				{view.paused ? 'Uhr weiterlaufen lassen' : 'Uhr anhalten'}
			</button>
			<button type="button" disabled={!current?.canUndo || busy} onclick={undo}>
				{current?.canUndo ? `Zurücknehmen: ${current.canUndo}` : 'Nichts zurückzunehmen'}
			</button>
			<input
				class="push search"
				type="search"
				placeholder="Wert suchen"
				aria-label="Wert suchen"
				bind:value={search}
			/>
		</div>
	</section>

	{#if !current}
		<p class="muted">Lädt …</p>
	{/if}
	{#each groups as group, at (group.id)}
		{const unfolded = $derived(!!search.trim() || (opened[group.id] ?? at === 0))}
		<details class="panel" open={unfolded}>
			<summary
				onclick={(event) => {
					event.preventDefault();
					opened[group.id] = !unfolded;
				}}
			>
				{group.title}
				{#if group.values.some(({ key }) => drafts[`${group.id}/${key}`])}
					<span class="changed">geändert</span>
				{/if}
			</summary>
			<div class="values">
				{#each group.values as entry (entry.key)}
					{const id = $derived(`${group.id}/${entry.key}`)}
					{const draft = $derived(drafts[id])}
					{const moved = $derived(!!draft && !entry.live && !same(draft.before, entry.value))}
					<div class={['line', draft && 'edited']}>
						<div>
							<b>{entry.label}</b>
							{#if entry.help}<small class="muted">{entry.help}</small>{/if}
						</div>
						<div class="input">
							<ValueInput
								shape={entry.shape}
								value={draft ? draft.value : entry.value}
								label={entry.label}
								{view}
								onchange={(value) => edit(id, entry.value, value)}
							/>
							{#if moved}
								<p class="error">
									Hat sich inzwischen geändert.
									<button type="button" class="small" onclick={() => (drafts = without(id))}>
										Neuen Wert zeigen
									</button>
								</p>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</details>
	{:else}
		{#if current}<p class="muted">Kein Wert heisst so.</p>{/if}
	{/each}

	{#if count}
		<div class="bar">
			<b>{count === 1 ? '1 Wert geändert' : `${count} Werte geändert`}</b>
			<button type="button" class="push" onclick={() => (drafts = {})}>Verwerfen</button>
			<button type="button" class="main" disabled={busy} onclick={apply}>Übernehmen</button>
		</div>
	{/if}
</div>

<style>
	.flow {
		display: grid;
		gap: 1rem;
	}
	.note {
		border-color: var(--gold);
	}
	.search {
		width: 14rem;
	}
	summary {
		font-size: 1.15rem;
		font-weight: 700;
		cursor: pointer;
	}
	.changed {
		margin-left: 0.5rem;
		color: var(--gold);
		font-size: 0.9rem;
	}
	.values {
		display: grid;
		margin-top: 0.8rem;
	}
	.line {
		display: grid;
		grid-template-columns: minmax(9rem, 1fr) minmax(0, 2.4fr);
		gap: 1rem;
		padding: 0.6rem 0.6rem;
		border-top: 1px solid var(--line);
	}
	.edited {
		background: #fcd34d14;
		box-shadow: inset 3px 0 var(--gold);
	}
	small {
		display: block;
	}
	.input {
		min-width: 0;
	}
	.bar {
		position: sticky;
		bottom: -2rem;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.8rem 1rem;
		border: 1px solid var(--gold);
		border-radius: var(--radius);
		background: #13101f;
	}
</style>
