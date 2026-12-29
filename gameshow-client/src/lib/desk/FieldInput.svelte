<script lang="ts">
	import type { Field, Location } from 'gameshow-sdk/settings';
	import { say } from './act.svelte';
	import { previewUrl, uploadImage, type ImageOptions } from './image';
	import LocationPicker from './LocationPicker.svelte';

	let { field, value, onchange }: { field: Field; value: any; onchange: (value: unknown) => void } =
		$props();
	let busy = $state(false);
	let mapOpen = $state(false);

	async function choose(file: File | undefined, options: ImageOptions) {
		if (!file) return;
		busy = true;
		try {
			onchange(await uploadImage(file, options));
		} catch (error) {
			say((error as Error).message, true);
		}
		busy = false;
	}
</script>

{#if field.type === 'boolean'}
	<label class="check">
		<input type="checkbox" checked={value} onchange={(e) => onchange(e.currentTarget.checked)} />
		{field.label}
	</label>
{:else if field.type === 'location'}
	<div class="block">
		<div class="row">
			<b>{field.label}</b>
			<span class="muted">{value ? `${value.lat}, ${value.lng}` : 'noch kein Ort'}</span>
			<button type="button" class="small" onclick={() => (mapOpen = !mapOpen)}>
				{mapOpen ? 'Karte schliessen' : 'Auf der Karte wählen'}
			</button>
		</div>
		{#if mapOpen}<LocationPicker
				value={value as Location | null}
				bounds={field.bounds}
				{onchange}
			/>{/if}
	</div>
{:else if field.type === 'image'}
	{const files = $derived(((field.tiles || field.levels ? value : [value]) as string[]).filter(Boolean))}
	<!-- Von den Stufen genügt die schärfste. -->
	{const paths = $derived(field.levels ? files.slice(-1) : files)}
	<div class="block">
		<div class="row">
			{#if paths.length && previewUrl(paths[0])}
				<div class="thumb" style="--t: {field.tiles ?? 1}; --r: {field.ratio ?? 1}">
					{#each paths as path (path)}<img src={previewUrl(path)} alt="" />{/each}
				</div>
			{:else}
				<span class="muted">{paths.length ? 'Mitgeliefertes Bild' : 'Noch kein Bild'}</span>
			{/if}
			<label class="button">
				{busy ? 'Lädt …' : paths.length ? 'Ersetzen' : `${field.label} wählen`}
				<input
					type="file"
					accept="image/png,image/jpeg,image/webp"
					disabled={busy}
					onchange={(e) => choose(e.currentTarget.files?.[0], field)}
				/>
			</label>
		</div>
	</div>
{:else if field.type !== 'list'}
	<label>
		{field.label}{field.type === 'number' && field.unit ? ` (${field.unit})` : ''}
		{#if field.type === 'number'}
			<input
				type="number"
				min={field.min}
				max={field.max}
				step={field.step ?? 1}
				{value}
				onchange={(e) => onchange(e.currentTarget.valueAsNumber)}
			/>
		{:else if field.type === 'select'}
			<select {value} onchange={(e) => onchange(e.currentTarget.value)}>
				{#each field.options as option (option.value)}
					<option value={option.value}>{option.label}</option>
				{/each}
			</select>
		{:else if field.long}
			<textarea
				{value}
				rows="6"
				placeholder={field.placeholder}
				onchange={(e) => onchange(e.currentTarget.value)}
			></textarea>
		{:else}
			<input {value} placeholder={field.placeholder} onchange={(e) => onchange(e.currentTarget.value)} />
		{/if}
	</label>
{/if}

<style>
	.block {
		display: grid;
		gap: 0.6rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	label:has(textarea) {
		grid-column: 1 / -1;
	}
	textarea {
		width: 100%;
		resize: vertical;
		line-height: 1.5;
	}
	.thumb {
		display: grid;
		grid-template-columns: repeat(var(--t), 1fr);
		width: 6rem;
		aspect-ratio: var(--r);
		overflow: hidden;
		border-radius: 0.6rem;
	}
	img {
		width: 100%;
		display: block;
	}
	.button input {
		position: absolute;
		width: 1px;
		min-height: 0;
		height: 1px;
		opacity: 0;
	}
	.button {
		position: relative;
	}
	.button:focus-within {
		outline: 3px solid var(--gold);
	}
</style>
