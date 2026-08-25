<script lang="ts">
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import Icon from '@iconify/svelte';
	import {
		collectSettings,
		describeSettings,
		downloadSettings,
		serializeSettings,
		settingsFileName,
		type SettingsSection
	} from '$services/settings/SettingsExport';

	let sections: SettingsSection[] = [];
	let json = '';
	let feedback: { ok: boolean; text: string } | undefined;

	/** Stores are read on demand, so every refresh shows the current values. */
	function refresh() {
		const settings = collectSettings();

		sections = describeSettings(settings);
		json = serializeSettings(settings);
	}

	refresh();

	function saveFile() {
		refresh();

		try {
			downloadSettings(json, settingsFileName());
			feedback = { ok: true, text: 'Datei gespeichert.' };
		} catch (error) {
			feedback = { ok: false, text: `Speichern fehlgeschlagen: ${String(error)}` };
		}
	}

	async function copyToClipboard() {
		refresh();

		try {
			await navigator.clipboard.writeText(json);
			feedback = { ok: true, text: 'JSON in die Zwischenablage kopiert.' };
		} catch {
			// Clipboard access needs a secure context; the textarea below is
			// still selectable, so this is a hint rather than a dead end.
			feedback = {
				ok: false,
				text: 'Zwischenablage nicht verfügbar. Text unten markieren und kopieren.'
			};
		}
	}
</script>

<div class="mx-auto max-w-4xl">
	<GroupBox title="Einstellungen exportieren" subtitle="Alles, was hier eingegeben wurde, als JSON">
		<svelte:fragment slot="actions">
			<button class="btn btn-ghost btn-sm gap-2 normal-case" on:click={refresh}>
				<Icon icon="mdi:refresh" width="16" />
				Aktualisieren
			</button>
		</svelte:fragment>

		<div class="flex flex-col gap-2">
			{#each sections as section (section.id)}
				<div
					class="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-box border border-base-content/10 bg-base-100/50 p-3"
				>
					<span class="min-w-28 font-semibold">{section.label}</span>
					<span class="text-sm text-base-content/60">{section.summary}</span>
				</div>
			{/each}
		</div>

		<div class="mt-4 flex flex-wrap gap-2">
			<button class="btn btn-primary gap-2 normal-case" on:click={saveFile}>
				<Icon icon="mdi:download-outline" width="18" />
				Als Datei speichern
			</button>
			<button class="btn btn-outline gap-2 normal-case" on:click={copyToClipboard}>
				<Icon icon="mdi:content-copy" width="18" />
				In Zwischenablage
			</button>
		</div>

		{#if feedback}
			<div class="mt-3 alert py-2 text-sm {feedback.ok ? 'alert-success' : 'alert-warning'}">
				<Icon icon={feedback.ok ? 'mdi:check-circle-outline' : 'mdi:alert-outline'} width="18" />
				<span>{feedback.text}</span>
			</div>
		{/if}

		<p class="mt-3 text-xs text-base-content/45">
			Punktestände und laufende Runden sind nicht dabei – die kommen beim Verbinden vom Server.
		</p>
	</GroupBox>

	<GroupBox title="Vorschau" subtitle="Der Inhalt der Datei">
		<textarea
			class="textarea textarea-bordered h-80 w-full bg-base-100/60 font-mono text-xs leading-relaxed focus:border-primary focus:outline-none"
			readonly
			spellcheck="false"
			value={json}
		/>
	</GroupBox>
</div>
