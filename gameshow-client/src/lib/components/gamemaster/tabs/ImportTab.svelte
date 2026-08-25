<script lang="ts">
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import ErrorMessage from '$components/alerts/ErrorMessage.svelte';
	import Icon from '@iconify/svelte';
	import { gameshowStarted } from '$stores/GameStore';
	import { applySettings, parseSettingsFile, type ImportReport } from '$services/settings/SettingsImport';

	let json = '';
	let fileName: string | undefined;
	let error: string | undefined;
	let report: ImportReport | undefined;
	let fileInput: HTMLInputElement;

	async function pickFile(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];

		if (!file) {
			return;
		}

		fileName = file.name;
		error = undefined;
		report = undefined;

		try {
			json = await file.text();
		} catch (cause) {
			error = `Datei konnte nicht gelesen werden: ${String(cause)}`;
		}

		// Without this, picking the same file twice in a row fires no change.
		fileInput.value = '';
	}

	function runImport() {
		error = undefined;
		report = undefined;

		const parsed = parseSettingsFile(json);

		if (!parsed.ok) {
			error = parsed.error;
			return;
		}

		report = applySettings(parsed.settings);
	}

	function clear() {
		json = '';
		fileName = undefined;
		error = undefined;
		report = undefined;
	}
</script>

<div class="mx-auto max-w-4xl">
	{#if $gameshowStarted}
		<div class="alert alert-warning mb-4">
			<Icon icon="mdi:alert-outline" width="22" />
			<div>
				<h3 class="font-semibold">Die Show läuft bereits</h3>
				<p class="text-sm opacity-85">
					Ein Import überschreibt die Einstellungen der noch nicht gestarteten Spiele. Punkte und
					laufende Runden bleiben unberührt.
				</p>
			</div>
		</div>
	{/if}

	<GroupBox title="Einstellungen importieren" subtitle="Eine zuvor exportierte JSON-Datei einlesen">
		<div class="flex flex-wrap items-center gap-2">
			<button class="btn btn-outline btn-sm gap-2 normal-case" on:click={() => fileInput.click()}>
				<Icon icon="mdi:file-upload-outline" width="18" />
				Datei wählen
			</button>

			<input
				bind:this={fileInput}
				type="file"
				accept="application/json,.json"
				class="hidden"
				on:change={pickFile}
			/>

			{#if fileName}
				<span class="badge gap-1.5 border-base-content/15 bg-base-100/60 py-3 font-mono text-xs">
					<Icon icon="mdi:file-outline" width="13" />
					{fileName}
				</span>
			{/if}

			<span class="text-xs text-base-content/45">oder JSON unten einfügen</span>
		</div>

		<textarea
			class="textarea textarea-bordered mt-3 h-64 w-full bg-base-100/60 font-mono text-xs leading-relaxed focus:border-primary focus:outline-none"
			spellcheck="false"
			placeholder={'{\n\t"version": 1,\n\t"show": { … },\n\t"games": { … }\n}'}
			bind:value={json}
		/>

		<div class="mt-3 flex flex-wrap gap-2">
			<button
				class="btn btn-primary gap-2 normal-case"
				disabled={json.trim().length === 0}
				on:click={runImport}
			>
				<Icon icon="mdi:database-import-outline" width="18" />
				Importieren
			</button>
			<button class="btn btn-ghost gap-2 normal-case" on:click={clear}>
				<Icon icon="mdi:eraser" width="18" />
				Leeren
			</button>
		</div>

		{#if error}
			<div class="mt-3">
				<ErrorMessage message={error} title="Import fehlgeschlagen" />
			</div>
		{/if}
	</GroupBox>

	{#if report}
		<GroupBox title="Ergebnis" subtitle="Was übernommen wurde">
			{#if report.applied.length === 0}
				<p class="text-sm text-base-content/55">Nichts übernommen.</p>
			{:else}
				<ul class="flex flex-col gap-1.5">
					{#each report.applied as line}
						<li class="flex items-start gap-2 text-sm">
							<Icon icon="mdi:check-circle-outline" width="16" class="mt-0.5 shrink-0 text-success" />
							<span>{line}</span>
						</li>
					{/each}
				</ul>
			{/if}

			{#if report.warnings.length > 0}
				<div class="mt-4 border-t border-base-content/10 pt-3">
					<p class="mb-2 text-xs uppercase tracking-wider text-base-content/45">Übersprungen</p>
					<ul class="flex flex-col gap-1.5">
						{#each report.warnings as line}
							<li class="flex items-start gap-2 text-sm text-base-content/70">
								<Icon icon="mdi:alert-outline" width="16" class="mt-0.5 shrink-0 text-warning" />
								<span>{line}</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</GroupBox>
	{/if}
</div>
