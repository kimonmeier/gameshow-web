<script lang="ts">
	import type { GameSettings, ShowView } from 'gameshow-lib/protocol';
	import { session } from '../session.svelte';
	import { act, say } from './act.svelte';
	import { readTransfer, writeTransfer } from './transfer';

	let { view }: { view: ShowView } = $props();
	const load = (id: string) =>
		new Promise<GameSettings | null>((resolve) => session.wire.emit('loadSettings', id, resolve));

	async function download() {
		const games: Record<string, GameSettings> = {};
		for (const { id } of view.desk!.games) {
			const settings = await load(id);
			if (settings) games[id] = settings;
		}
		const text = writeTransfer(games, { targetPoints: view.targetPoints, twitch: view.twitch });
		const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
		const day = new Date().toLocaleDateString('sv');
		Object.assign(document.createElement('a'), {
			href: url,
			download: `gameshow-einstellungen-${day}.json`,
		}).click();
		setTimeout(() => URL.revokeObjectURL(url), 1_000);
	}

	async function upload(file: File | undefined) {
		if (!file) return;
		try {
			const { games, show } = readTransfer(await file.text());
			const known = view.desk!.games.filter(({ id }) => games[id]);
			if (!confirm(`Einstellungen ersetzen: ${known.map(({ name }) => name).join(', ')}?`)) return;
			for (const { id } of known) {
				const current = await load(id);
				await new Promise((resolve) =>
					session.wire.emit('saveSettings', id, { ...current?.settings, ...games[id] }, resolve),
				);
			}
			await act({ do: 'configure', targetPoints: show?.targetPoints, twitch: show?.twitch });
			say(`Übernommen: ${known.map(({ name }) => name).join(', ')}.`);
		} catch (error) {
			say((error as Error).message, true);
		}
	}
</script>

<section class="panel">
	<h2>Import und Export</h2>
	<p class="muted">
		Die Datei enthält die Fragen und Einstellungen aller Spiele. Hochgeladene Bilder bleiben auf dem
		Server. Dateien aus der früheren Web-Version gehen auch.
	</p>
	<div class="row">
		<button type="button" class="main" onclick={download}>Als Datei speichern</button>
		<label class="button">
			Datei laden
			<input
				type="file"
				accept=".json"
				onchange={(e) => {
					void upload(e.currentTarget.files?.[0]);
					e.currentTarget.value = '';
				}}
			/>
		</label>
	</div>
</section>

<style>
	.button {
		position: relative;
	}
	input {
		position: absolute;
		width: 1px;
		min-height: 0;
		height: 1px;
		opacity: 0;
	}
</style>
