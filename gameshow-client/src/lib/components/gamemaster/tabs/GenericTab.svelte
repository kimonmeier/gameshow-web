<script lang="ts">
	import Select from '$components/formular/Select.svelte';
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import FormField from '$components/formular/FormField.svelte';
	import GameshowButton from '$components/button/GameshowButton.svelte';
	import GenericTabSteuerung from '../generic/GenericTabSteuerung.svelte';
	import PointCounter from '../generic/PointCounter.svelte';
	import App from '$services/GameManager';
	import { gameModules } from '$games/registry';
	import { gameMasterStreamerName, gamemasterCamLink, gameshowStarted } from '$stores/GameStore';
	import { pointsToWin } from '$stores/gamemaster/ShowSettingsStore';
	import { gamePoints, player } from '$stores/gamemaster/PlayerStore';
	import type { PlayerModel } from '$models/Player';
	import type { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
	import Icon from '@iconify/svelte';

	/** One row of the scoreboard: a player and the two counters next to them. */
	interface ScoreRow {
		player: PlayerModel;
		showPoints: number;
		gamePoints: number;
	}

	const gameOptions = gameModules.map((module) => ({
		value: module.id,
		label: module.displayName
	}));

	let selectedGame: GameId = gameModules[0]?.id;

	/**
	 * Rebuilt whenever the roster or a score changes.
	 *
	 * The scores are read here rather than by a helper called from the markup:
	 * Svelte only re-renders an expression when a value it names changes, so a
	 * `pointsOf(id)` call in the template would keep showing the numbers from
	 * the first render while the socket updates went unnoticed.
	 */
	$: scoreRows = $player.map((entry): ScoreRow => {
		const points = $gamePoints.find((row) => row.playerId === entry.id);

		return {
			player: entry,
			showPoints: points?.showPoints ?? 0,
			gamePoints: points?.gamePoints ?? 0
		};
	});

	function initialsOf(name: string): string {
		return name.slice(0, 2).toUpperCase();
	}

	/**
	 * Moves one counter by `delta`, never below zero.
	 *
	 * Two things keep a burst of clicks from eating each other. The current
	 * value comes from the store rather than from the rendered row, which is
	 * only as fresh as the last render; and the new value is written locally
	 * before it goes on the wire, because the server's echo is a round trip
	 * away and until it lands the store still holds the old number.
	 */
	function adjustPoints(playerId: PlayerId, isShowPoints: boolean, delta: number): void {
		const entry = $gamePoints.find((row) => row.playerId === playerId);

		if (!entry) {
			return;
		}

		const current = isShowPoints ? entry.showPoints : entry.gamePoints;
		const next = Math.max(current + delta, 0);

		gamePoints.updatePoints(playerId, isShowPoints ? next : null, isShowPoints ? null : next);

		App.getInstance()
			.requireSocket()
			.emit(isShowPoints ? 'CHANGE_SHOW_POINTS' : 'CHANGE_GAME_POINTS', playerId, next);
	}

	function startShow(): void {
		if ($gameshowStarted) {
			return;
		}

		App.getInstance().requireSocket().emit('START_SHOW', $pointsToWin);
	}

	function startGame(): void {
		App.getInstance().startGame(selectedGame);
	}

	function updateStreamerName(): void {
		App.getInstance().requireSocket().emit('SET_STREAMER_NAME', $gameMasterStreamerName);
	}

	function updateCamUrl(): void {
		App.getInstance().requireSocket().emit('SET_STREAMER_CAM_LINK', $gamemasterCamLink ?? '');
	}
</script>

<div class="grid gap-4 lg:grid-cols-2">
	<div>
		<GroupBox title="Punkte" subtitle="Show- und Spielpunkte manuell korrigieren">
			{#if scoreRows.length === 0}
				<div class="flex flex-col items-center gap-2 py-8 text-center text-base-content/45">
					<Icon icon="mdi:account-off-outline" width="32" />
					<p class="text-sm">Noch keine Spieler verbunden.</p>
				</div>
			{:else}
				<div class="flex flex-col gap-3">
					{#each scoreRows as row (row.player.id)}
						<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3">
							<div class="mb-3 flex items-center gap-2">
								<div class="avatar placeholder">
									<div class="w-8 rounded-full bg-primary/20 text-primary">
										<span class="text-xs font-bold">{initialsOf(row.player.name)}</span>
									</div>
								</div>
								<span class="font-semibold">{row.player.name}</span>
							</div>

							<div class="grid gap-2 sm:grid-cols-2">
								<PointCounter
									label="Show"
									value={row.showPoints}
									on:adjust={(event) => adjustPoints(row.player.id, true, event.detail)}
								/>
								<PointCounter
									label="Spiel"
									value={row.gamePoints}
									on:adjust={(event) => adjustPoints(row.player.id, false, event.detail)}
								/>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</GroupBox>

		<GenericTabSteuerung />
	</div>

	<div>
		<GroupBox title="Show" subtitle="Ablauf starten und Spiel auswählen">
			<div class="flex flex-col gap-4">
				<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3">
					<FormField label="Punkte zum Sieg" stacked>
						<input
							type="number"
							min="1"
							bind:value={$pointsToWin}
							disabled={$gameshowStarted}
							class="input input-bordered input-sm w-full bg-base-100/60 focus:border-primary focus:outline-none"
						/>
					</FormField>

					<GameshowButton
						class="mt-3"
						wide
						variant={$gameshowStarted ? 'success' : 'primary'}
						disabled={$gameshowStarted}
						on:click={startShow}
					>
						<Icon
							icon={$gameshowStarted ? 'mdi:check-circle-outline' : 'mdi:play-circle-outline'}
							width="18"
						/>
						{$gameshowStarted ? 'Show läuft' : 'Show starten'}
					</GameshowButton>
				</div>

				<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3">
					<FormField label="Spiel" stacked>
						<Select bind:value={selectedGame} options={gameOptions} />
					</FormField>

					<GameshowButton class="mt-3" wide variant="secondary" on:click={startGame}>
						<Icon icon="mdi:rocket-launch-outline" width="18" />
						Spiel starten
					</GameshowButton>
				</div>
			</div>
		</GroupBox>

		<GroupBox title="Übertragung" subtitle="Twitch-Kanal und Moderator-Kamera">
			<FormField label="Twitch Name">
				<input
					type="text"
					placeholder="LH_Lucky"
					bind:value={$gameMasterStreamerName}
					on:blur={updateStreamerName}
					class="input input-bordered input-sm w-full bg-base-100/60 focus:border-primary focus:outline-none"
				/>
			</FormField>
			<FormField label="Moderator Cam">
				<input
					type="url"
					placeholder="https://vdo.ninja/?view=..."
					bind:value={$gamemasterCamLink}
					on:blur={updateCamUrl}
					class="input input-bordered input-sm w-full bg-base-100/60 focus:border-primary focus:outline-none"
				/>
			</FormField>
		</GroupBox>
	</div>
</div>
