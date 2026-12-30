<script lang="ts">
	import type { GameSettings, GameSummary } from 'gameshow-lib/protocol';
	import { emptyItem } from 'gameshow-sdk/settings';
	import { session } from '../session.svelte';
	import { say } from './act.svelte';
	import FieldInput from './FieldInput.svelte';

	/** Formular für ein Spiel. Die Felder kommen vom Spiel selbst. */
	let { game }: { game: GameSummary } = $props();
	let info = $state.raw<GameSettings | null>(null);
	let open = $state<string | null>(null);

	$effect(() => {
		const { id } = game;
		info = null;
		session.wire.emit('loadSettings', id, (result) => (info = result));
	});

	/** Speichert sofort. Der Server gibt zurück, was gilt und was noch fehlt. */
	function save(change: Record<string, unknown>) {
		session.wire.emit(
			'saveSettings',
			game.id,
			{ ...info!.settings, ...change },
			(result) => (info = result),
		);
	}
	const items = (key: string) => info!.settings[key] as Record<string, unknown>[];
	const replace = (key: string, at: number, change: Record<string, unknown>) =>
		save({ [key]: items(key).map((item, i) => (i === at ? { ...item, ...change } : item)) });

	function move(key: string, at: number, by: number) {
		const list = [...items(key)];
		const [item] = list.splice(at, 1);
		list.splice(at + by, 0, item);
		save({ [key]: list });
		open = `${key}-${at + by}`;
	}
	function title(item: Record<string, unknown>, at: number) {
		const texts = Object.values(item).filter((v) => typeof v === 'string' && v && !/^(upload:|secret\/)/.test(v));
		const line = texts.join(' · ');
		return (line.length > 90 ? `${line.slice(0, 90)} …` : line) || `Eintrag ${at + 1}`;
	}
	function resetUsed(key: string) {
		session.wire.emit('resetUsed', game.id, key, (result) => {
			info = result;
			say('Alle Einträge gelten wieder als neu.');
		});
	}
</script>

{#if info}
	<div class="flow">
		{#if info.problems.length}
			<div class="panel warn" role="status">
				<b>So startet das Spiel noch nicht</b>
				{#each info.problems.slice(0, 6) as problem (problem)}<p>{problem}</p>{/each}
			</div>
		{/if}
		{#if info.fields.some((field) => field.type !== 'list')}
			<section class="panel grid">
				{#each info.fields.filter((field) => field.type !== 'list') as field (field.key)}
					<FieldInput
						{field}
						value={info.settings[field.key]}
						onchange={(value) => save({ [field.key]: value })}
					/>
				{/each}
			</section>
		{/if}
		{#each info.fields.filter((field) => field.type === 'list') as field (field.key)}
			{const used = $derived(info.used[field.key])}
			<section class="panel">
				<div class="row">
					<h2>{field.label}</h2>
					<span class="muted">
						{items(field.key).length}, davon {used.filter(Boolean).length} schon gespielt
					</span>
					{#if used.some(Boolean)}
						<button type="button" class="small" onclick={() => resetUsed(field.key)}>
							Alle wieder freigeben
						</button>
					{/if}
					<button
						type="button"
						class="main small push"
						onclick={() => {
							open = `${field.key}-${items(field.key).length}`;
							save({ [field.key]: [...items(field.key), emptyItem(field.fields)] });
						}}
					>
						Hinzufügen
					</button>
				</div>
				{#if field.help}<p class="muted">{field.help}</p>{/if}
				<ol>
					{#each items(field.key) as item, at (at)}
						{const id = $derived(`${field.key}-${at}`)}
						<li class={[used[at] && 'used']}>
							<button
								type="button"
								class="title"
								aria-expanded={open === id}
								onclick={() => (open = open === id ? null : id)}
							>
								{title(item, at)}{used[at] ? ' (gespielt)' : ''}
							</button>
							{#if open === id}
								<div class="edit">
									{#each field.fields as sub (sub.key)}
										<FieldInput
											field={sub}
											value={item[sub.key]}
											onchange={(value) => replace(field.key, at, { [sub.key]: value })}
										/>
									{/each}
									<div class="row">
										<button type="button" class="small" disabled={at === 0} onclick={() => move(field.key, at, -1)}>
											Nach oben
										</button>
										<button
											type="button"
											class="small"
											disabled={at === items(field.key).length - 1}
											onclick={() => move(field.key, at, 1)}
										>
											Nach unten
										</button>
										<button
											type="button"
											class="small push"
											onclick={() => {
												open = null;
												save({ [field.key]: items(field.key).filter((_, i) => i !== at) });
											}}
										>
											Löschen
										</button>
									</div>
								</div>
							{/if}
						</li>
					{:else}
						<li class="muted">Noch nichts eingetragen.</li>
					{/each}
				</ol>
			</section>
		{/each}
	</div>
{:else}
	<p class="muted">Lädt …</p>
{/if}

<style>
	.flow {
		display: grid;
		gap: 1rem;
	}
	.warn {
		border-color: var(--gold);
		gap: 0.3rem;
	}
	.grid {
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		align-items: end;
	}
	ol {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.title {
		width: 100%;
		justify-content: start;
		background: var(--panel-2);
		font-weight: 500;
		text-align: left;
	}
	.used .title {
		color: var(--muted);
	}
	.edit {
		display: grid;
		gap: 0.8rem;
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 0 0 0.8rem 0.8rem;
	}
</style>
