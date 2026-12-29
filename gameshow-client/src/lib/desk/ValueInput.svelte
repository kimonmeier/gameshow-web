<script lang="ts">
	import { blank, type Shape } from 'gameshow-sdk/values';
	import type { ShowView } from 'gameshow-lib/protocol';
	import { labelOf } from '../people';
	import ValueInput from './ValueInput.svelte';

	/** Eingabefeld für einen beliebigen Wert. Ruft sich für Listen und Gruppen selbst auf. */
	let {
		shape,
		value,
		label,
		view,
		onchange,
	}: {
		shape: Shape;
		value: any;
		label: string;
		view: ShowView;
		onchange: (value: unknown) => void;
	} = $props();

	let shown = $state(false);
	const seated = $derived(view.people.filter((person) => person.team));
	const known = $derived({
		players: seated.map(({ id }) => id as string),
		teams: view.teams.map(({ id }) => id as string),
	});
	const options = $derived(
		shape.type === 'choice'
			? shape.options
			: shape.type === 'player'
				? seated.map(({ id, name }) => ({ value: id as string, label: name }))
				: view.teams.map(({ id }) => ({ value: id as string, label: labelOf(view, id) })),
	);
	const solid = $derived({ ...shape, nullable: false } as Shape);

	const replace = (at: number, next: unknown) =>
		onchange(value.map((item: unknown, i: number) => (i === at ? next : item)));

	/** Wer nicht mehr mitspielt, fällt beim Ändern heraus. */
	function forPlayer(id: string, next: unknown) {
		const entries = Object.entries(value).filter(
			([key]) => key !== id && known.players.includes(key),
		);
		onchange(Object.fromEntries(next === undefined ? entries : [...entries, [id, next]]));
	}
	/** Der erste Eintrag, den es in einer Liste ohne Doppelte noch nicht gibt. */
	function addItem() {
		if (shape.type !== 'list') return;
		const { item, unique } = shape;
		let next = blank(item, known);
		if (unique && item.type !== 'text') {
			const choices =
				item.type === 'choice'
					? item.options.map((option) => option.value)
					: item.type === 'player'
						? known.players
						: known.teams;
			next = choices.find((choice) => !value.includes(choice)) ?? next;
		}
		onchange([...value, next]);
	}
</script>

{#if value === null && shape.nullable && !['choice', 'player', 'team'].includes(shape.type)}
	<div class="row">
		<span class="muted">leer</span>
		<button type="button" class="small" onclick={() => onchange(blank(solid, known))}>
			{label} eintragen
		</button>
	</div>
{:else}
	<div class="value">
		{#if shape.type === 'number'}
			<div class="unit">
				<input
					type="number"
					step={shape.integer ? 1 : 'any'}
					min={shape.min}
					max={shape.max}
					{value}
					aria-label={label}
					oninput={({ currentTarget }) => {
						if (!Number.isNaN(currentTarget.valueAsNumber)) onchange(currentTarget.valueAsNumber);
					}}
				/>
				{#if shape.unit}<span class="muted">{shape.unit}</span>{/if}
			</div>
		{:else if shape.type === 'boolean'}
			<input
				type="checkbox"
				checked={value}
				aria-label={label}
				onchange={({ currentTarget }) => onchange(currentTarget.checked)}
			/>
		{:else if shape.type === 'text'}
			<input
				type={shape.secret && !shown ? 'password' : 'text'}
				autocomplete="off"
				spellcheck="false"
				{value}
				aria-label={label}
				oninput={({ currentTarget }) => onchange(currentTarget.value)}
			/>
			{#if shape.secret}
				<button type="button" class="small" onclick={() => (shown = !shown)}>
					{shown ? 'Verbergen' : 'Anzeigen'}
				</button>
			{/if}
		{:else if shape.type === 'choice' || shape.type === 'player' || shape.type === 'team'}
			<select
				value={value ?? ''}
				aria-label={label}
				onchange={({ currentTarget }) => onchange(currentTarget.value || null)}
			>
				{#if shape.nullable}<option value="">niemand / leer</option>{/if}
				{#if value !== null && !options.some((option) => option.value === value)}
					<option {value}>unbekannt</option>
				{/if}
				{#each options as option (option.value)}
					<option value={option.value}>{option.label}</option>
				{/each}
			</select>
		{:else if shape.type === 'object'}
			<div class="fields">
				{#each shape.fields as field (field.key)}
					<div class="field">
						<span class="muted">{field.label}</span>
						<ValueInput
							shape={field.shape}
							value={value[field.key] ?? null}
							label="{label}, {field.label}"
							{view}
							onchange={(next) => onchange({ ...value, [field.key]: next })}
						/>
					</div>
				{/each}
			</div>
		{:else if shape.type === 'list'}
			<div class={['items', shape.labels && 'tiled']}>
				{#each value as item, at (at)}
					{const name = $derived(shape.labels?.[at] ?? `${at + 1}`)}
					<div class="item">
						<span class="muted name" title={name}>{name}</span>
						<ValueInput
							shape={shape.item}
							value={item}
							label="{label}, {name}"
							{view}
							onchange={(next) => replace(at, next)}
						/>
						{#if !shape.labels}
							<button
								type="button"
								class="small"
								aria-label="{label}, {name} entfernen"
								onclick={() => onchange(value.filter((_: unknown, i: number) => i !== at))}
							>
								Entfernen
							</button>
						{/if}
					</div>
				{/each}
				{#if !shape.labels}
					<div>
						<button type="button" class="small" onclick={addItem}>Eintrag hinzufügen</button>
					</div>
				{/if}
			</div>
		{:else}
			<div class="items">
				{#each seated as person (person.id)}
					<div class="item">
						<span class="muted name">{person.name}</span>
						{#if value[person.id] === undefined}
							<span class="muted">leer</span>
							<button
								type="button"
								class="small"
								onclick={() => forPlayer(person.id, blank(shape.item, known))}
							>
								Eintragen
							</button>
						{:else}
							<ValueInput
								shape={shape.item}
								value={value[person.id]}
								label="{label}, {person.name}"
								{view}
								onchange={(next) => forPlayer(person.id, next)}
							/>
							<button type="button" class="small" onclick={() => forPlayer(person.id, undefined)}>
								Leeren
							</button>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
		{#if shape.nullable && value !== null && !['choice', 'player', 'team'].includes(shape.type)}
			<button type="button" class="small" onclick={() => onchange(null)}>Leeren</button>
		{/if}
	</div>
{/if}

<style>
	.value {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.unit,
	select,
	input:not([type='checkbox']) {
		flex: 1 1 8rem;
		min-width: 0;
	}
	.unit {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.fields {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0.5rem;
	}
	.field {
		display: grid;
		gap: 0.15rem;
		align-content: start;
		min-width: 0;
		font-size: 0.95rem;
	}
	.items {
		display: grid;
		flex: 1;
		gap: 0.4rem;
		max-height: 26rem;
		overflow-y: auto;
		padding: 0.2rem;
	}
	.tiled {
		grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
	}
	.item {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
	}
	.name {
		flex: 0 1 auto;
		min-width: 1.5rem;
		max-width: 10rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
