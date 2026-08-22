<script lang="ts">
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import FormField from '$components/formular/FormField.svelte';
	import Select from '$components/formular/Select.svelte';
	import App from '$services/GameManager';
	import { gameModules } from '$games/registry';
	import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
	import { currentGameState, gameshowControlType } from '$stores/GameStore';
	import { player } from '$stores/gamemaster/PlayerStore';
	import { eventLog } from '$stores/ExpertStore';
	import type { GameId } from 'gameshow-lib/OpaqueTypes';
	import Icon from '@iconify/svelte';

	/** Every event the client may send, for the raw sender's autocomplete. */
	const KNOWN_EVENTS = [
		'START_SHOW',
		'CHANGE_GAME_POINTS',
		'CHANGE_SHOW_POINTS',
		'GIVE_PLAYER_CONTROL',
		'TAKE_PLAYER_CONTROL',
		'LOCK_BUZZER',
		'RELEASE_BUZZER',
		'PLAY_SOUND',
		'STOP_SOUND',
		'SET_STREAMER_NAME',
		'SET_STREAMER_CAM_LINK',
		'PLAYER_BUZZED',
		'FORCE_SCREEN',
		'FORCE_FINISH_GAME',
		'FORCE_STATE_SYNC',
		'START_MEMORY',
		'PLAY_NEXT_ROUND',
		'CLICK_CARD',
		'KARTENKUNDE_START',
		'KARTENKUNDE_NEXT_QUESTION',
		'KARTENKUNDE_REVEAL',
		'KARTENKUNDE_PLACE_GUESS',
		'KARTENKUNDE_LOCK_IN'
	];

	const screenOptions = [
		{ value: ShowScreen.PAUSE, label: 'Pause' },
		{ value: ShowScreen.INGAME, label: 'Im Spiel' },
		{ value: ShowScreen.SHOW_POINTS, label: 'Punktestand' },
		{ value: ShowScreen.WINNER_SCREEN, label: 'Gewinner' }
	];

	const gameOptions = gameModules.map((module) => ({ value: module.id, label: module.displayName }));

	let targetScreen: ShowScreen = ShowScreen.PAUSE;
	let targetGame: GameId = gameModules[0]?.id;

	let rawEvent = 'FORCE_STATE_SYNC';
	let rawArgs = '[]';
	let rawFeedback: { ok: boolean; text: string } | undefined;

	function forceScreen() {
		App.getInstance().requireSocket().emit(
			'FORCE_SCREEN',
			targetScreen,
			targetScreen === ShowScreen.INGAME ? targetGame : undefined
		);
	}

	function forceFinish() {
		App.getInstance().requireSocket().emit('FORCE_FINISH_GAME');
	}

	function forceResync() {
		App.getInstance().requireSocket().emit('FORCE_STATE_SYNC');
	}

	/** Local-only: fixes this browser without touching anyone else. */
	function localScreen(screen: ShowScreen) {
		switch (screen) {
			case ShowScreen.PAUSE:
				currentGameState.stopGame();
				break;
			case ShowScreen.INGAME:
				currentGameState.showGameImmediately(targetGame);
				break;
			case ShowScreen.SHOW_POINTS:
				currentGameState.showScoreboard();
				break;
			case ShowScreen.WINNER_SCREEN:
				currentGameState.endShowWithWinner($player[0]?.id ?? '');
				break;
		}
	}

	function sendRaw() {
		let parsed: unknown;

		try {
			parsed = JSON.parse(rawArgs);
		} catch (error) {
			rawFeedback = { ok: false, text: `Argumente sind kein gültiges JSON: ${String(error)}` };
			return;
		}

		if (!Array.isArray(parsed)) {
			rawFeedback = { ok: false, text: 'Argumente müssen ein JSON-Array sein, z. B. [5]' };
			return;
		}

		if (rawEvent.trim().length === 0) {
			rawFeedback = { ok: false, text: 'Kein Event-Name angegeben.' };
			return;
		}

		try {
			App.getInstance().sendRaw(rawEvent.trim(), parsed);
			rawFeedback = { ok: true, text: `${rawEvent.trim()} gesendet.` };
		} catch (error) {
			rawFeedback = { ok: false, text: String(error) };
		}
	}

	function formatArgs(args: unknown[]): string {
		try {
			const text = JSON.stringify(args);
			return text.length > 160 ? `${text.slice(0, 160)}…` : text;
		} catch {
			return '[nicht serialisierbar]';
		}
	}

	$: currentScreen = $currentGameState.type;
</script>

<div class="mx-auto max-w-4xl">
	<div class="alert alert-warning mb-4">
		<Icon icon="mdi:alert-outline" width="22" />
		<div>
			<h3 class="font-semibold">Expertenmodus</h3>
			<p class="text-sm opacity-85">
				Diese Werkzeuge umgehen den normalen Ablauf. Nutze sie, wenn die Show hängt.
			</p>
		</div>
	</div>

	<GroupBox title="Aktueller Zustand" subtitle="Was dieser Browser gerade anzeigt">
		<div class="flex flex-wrap gap-2">
			<div class="badge badge-lg gap-2 border-base-content/15 bg-base-100/60 py-3 font-mono">
				<Icon icon="mdi:monitor" width="14" />
				{currentScreen}
			</div>
			<div class="badge badge-lg gap-2 border-base-content/15 bg-base-100/60 py-3 font-mono">
				<Icon icon="mdi:gesture-tap-button" width="14" />
				Control: {$gameshowControlType ? 'aktiv' : 'keins'}
			</div>
			<div class="badge badge-lg gap-2 border-base-content/15 bg-base-100/60 py-3 font-mono">
				<Icon icon="mdi:account-group" width="14" />
				{$player.length} Spieler
			</div>
		</div>
	</GroupBox>

	<GroupBox title="Bildschirm erzwingen" subtitle="Setzt alle Clients auf einen Zustand">
		<div class="grid gap-3 sm:grid-cols-2">
			<FormField label="Bildschirm" stacked>
				<Select bind:value={targetScreen} options={screenOptions} />
			</FormField>

			{#if targetScreen === ShowScreen.INGAME}
				<FormField label="Spiel" stacked>
					<Select bind:value={targetGame} options={gameOptions} />
				</FormField>
			{/if}
		</div>

		<div class="mt-3 flex flex-wrap gap-2">
			<button class="btn btn-primary btn-sm gap-2 normal-case" on:click={forceScreen}>
				<Icon icon="mdi:broadcast" width="18" />
				An alle senden
			</button>
			<button
				class="btn btn-outline btn-sm gap-2 normal-case"
				on:click={() => localScreen(targetScreen)}
			>
				<Icon icon="mdi:monitor-arrow-down" width="18" />
				Nur dieser Browser
			</button>
		</div>
	</GroupBox>

	<GroupBox title="Spiel entsperren" subtitle="Wenn ein Spiel nicht weitergeht">
		<div class="flex flex-wrap gap-2">
			<button class="btn btn-warning btn-sm gap-2 normal-case" on:click={forceFinish}>
				<Icon icon="mdi:flag-checkered" width="18" />
				Spiel beenden &amp; Sieger küren
			</button>
			<button class="btn btn-outline btn-sm gap-2 normal-case" on:click={forceResync}>
				<Icon icon="mdi:sync" width="18" />
				Alle Clients neu synchronisieren
			</button>
		</div>
		<p class="mt-2 text-xs text-base-content/45">
			„Spiel beenden“ wertet die aktuellen Spielpunkte aus – wie am regulären Rundenende.
		</p>
	</GroupBox>

	<GroupBox title="Rohes Paket senden" subtitle="Beliebiges Event an den Server">
		<FormField label="Event" stacked>
			<input
				list="expert-events"
				bind:value={rawEvent}
				class="input input-bordered input-sm w-full bg-base-100/60 font-mono focus:border-primary focus:outline-none"
				placeholder="FORCE_STATE_SYNC"
			/>
			<datalist id="expert-events">
				{#each KNOWN_EVENTS as name}
					<option value={name}></option>
				{/each}
			</datalist>
		</FormField>

		<FormField label="Argumente (JSON-Array)" stacked hint="Beispiel: [&quot;spielerId&quot;, 3]">
			<textarea
				bind:value={rawArgs}
				rows="3"
				class="textarea textarea-bordered w-full bg-base-100/60 font-mono text-sm focus:border-primary focus:outline-none"
				placeholder="[]"
			/>
		</FormField>

		<div class="mt-3 flex items-center gap-3">
			<button class="btn btn-secondary btn-sm gap-2 normal-case" on:click={sendRaw}>
				<Icon icon="mdi:send-outline" width="18" />
				Senden
			</button>

			{#if rawFeedback}
				<span
					class="flex items-center gap-1.5 text-sm {rawFeedback.ok
						? 'text-success'
						: 'text-error'}"
				>
					<Icon
						icon={rawFeedback.ok ? 'mdi:check-circle-outline' : 'mdi:alert-circle-outline'}
						width="16"
					/>
					{rawFeedback.text}
				</span>
			{/if}
		</div>
	</GroupBox>

	<GroupBox title="Event-Log" subtitle="Letzter Socket-Verkehr dieses Browsers">
		<div slot="actions">
			<button class="btn btn-ghost btn-xs gap-1 normal-case" on:click={() => eventLog.clear()}>
				<Icon icon="mdi:notification-clear-all" width="14" />
				Leeren
			</button>
		</div>

		{#if $eventLog.length === 0}
			<div class="py-6 text-center text-sm text-base-content/45">
				Noch kein Verkehr aufgezeichnet.
			</div>
		{:else}
			<div class="max-h-80 overflow-y-auto rounded-box border border-base-content/10 bg-base-100/40">
				<table class="table table-xs">
					<tbody>
						{#each $eventLog as entry (entry.id)}
							<tr class="border-base-content/5">
								<td class="w-16 font-mono text-xs text-base-content/45">
									{new Date(entry.at).toLocaleTimeString()}
								</td>
								<td class="w-10">
									<span
										class="badge badge-xs {entry.direction === 'in'
											? 'badge-info'
											: 'badge-success'}"
									>
										{entry.direction === 'in' ? '↓' : '↑'}
									</span>
								</td>
								<td class="font-mono text-xs font-semibold">{entry.event}</td>
								<td class="font-mono text-xs text-base-content/50">{formatArgs(entry.args)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</GroupBox>
</div>
