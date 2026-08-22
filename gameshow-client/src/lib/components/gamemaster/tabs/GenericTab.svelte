<script lang="ts">
	import Select from '$components/formular/Select.svelte';
	import GroupBox from '$components/groupBox/GroupBox.svelte';
	import { gameshowStarted } from '$stores/GameStore';
	import { gamePoints, player } from '$stores/gamemaster/PlayerStore';
	import App from '$services/GameManager';
	import GameshowButton from '$lib/components/button/GameshowButton.svelte';
	import FormField from '$lib/components/formular/FormField.svelte';
	import GenericTabSteuerung from '../generic/GenericTabSteuerung.svelte';
	import type { GameId, PlayerId } from 'gameshow-lib/OpaqueTypes';
	import { gameModules } from '$games/registry';
	import Icon from '@iconify/svelte';

	let selectedGame: GameId = gameModules[0]?.id;
	let pointsToWin = 5;
	let streamerName: string;
	let broadcasterUrl: string;

	function adjustPoints(playerId: PlayerId, isShowPoints: boolean, delta: number) {
		const entry = $gamePoints.find((x) => x.playerId == playerId);

		if (!entry) {
			return;
		}

		if (isShowPoints) {
			App.getInstance().requireSocket().emit(
				'CHANGE_SHOW_POINTS',
				playerId,
				Math.max(entry.showPoints + delta, 0)
			);
		} else {
			App.getInstance().requireSocket().emit(
				'CHANGE_GAME_POINTS',
				playerId,
				Math.max(entry.gamePoints + delta, 0)
			);
		}
	}

	function startShow() {
		if ($gameshowStarted) {
			return;
		}

		App.getInstance().requireSocket().emit('START_SHOW', pointsToWin);
	}

	function startGame() {
		App.getInstance().startGame(selectedGame);
	}

	function updateStreamerName() {
		App.getInstance().requireSocket().emit('SET_STREAMER_NAME', streamerName);
	}

	function updateCamUrl() {
		App.getInstance().requireSocket().emit('SET_STREAMER_CAM_LINK', broadcasterUrl);
	}

	const gameOptions = gameModules.map((module) => ({
		value: module.id,
		label: module.displayName
	}));

	function pointsOf(playerId: PlayerId) {
		return $gamePoints.find((x) => x.playerId == playerId);
	}
</script>

<div class="grid gap-4 lg:grid-cols-2">
	<div>
		<GroupBox title="Punkte" subtitle="Show- und Spielpunkte manuell korrigieren">
			{#if $player.length === 0}
				<div class="flex flex-col items-center gap-2 py-8 text-center text-base-content/45">
					<Icon icon="mdi:account-off-outline" width="32" />
					<p class="text-sm">Noch keine Spieler verbunden.</p>
				</div>
			{:else}
				<div class="flex flex-col gap-3">
					{#each $player as currentPlayer (currentPlayer.id)}
						<div class="rounded-box border border-base-content/10 bg-base-100/50 p-3">
							<div class="mb-3 flex items-center gap-2">
								<div class="avatar placeholder">
									<div class="w-8 rounded-full bg-primary/20 text-primary">
										<span class="text-xs font-bold">
											{currentPlayer.name.slice(0, 2).toUpperCase()}
										</span>
									</div>
								</div>
								<span class="font-semibold">{currentPlayer.name}</span>
							</div>

							<div class="grid gap-2 sm:grid-cols-2">
								{#each [{ label: 'Show', isShow: true, value: pointsOf(currentPlayer.id)?.showPoints ?? 0 }, { label: 'Spiel', isShow: false, value: pointsOf(currentPlayer.id)?.gamePoints ?? 0 }] as counter}
									<div
										class="flex items-center justify-between gap-2 rounded-btn bg-base-200/60 p-1.5"
									>
										<button
											class="btn btn-circle btn-ghost btn-xs text-error hover:bg-error/15"
											aria-label="{counter.label}punkt abziehen"
											on:click={() => adjustPoints(currentPlayer.id, counter.isShow, -1)}
										>
											<Icon icon="mdi:minus" width="16" />
										</button>
										<div class="text-center leading-none">
											<div class="readout text-lg">{counter.value}</div>
											<div class="text-[0.65rem] uppercase tracking-wider text-base-content/45">
												{counter.label}
											</div>
										</div>
										<button
											class="btn btn-circle btn-ghost btn-xs text-success hover:bg-success/15"
											aria-label="{counter.label}punkt hinzufügen"
											on:click={() => adjustPoints(currentPlayer.id, counter.isShow, 1)}
										>
											<Icon icon="mdi:plus" width="16" />
										</button>
									</div>
								{/each}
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
							bind:value={pointsToWin}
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
						<Icon icon={$gameshowStarted ? 'mdi:check-circle-outline' : 'mdi:play-circle-outline'} width="18" />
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
					bind:value={streamerName}
					on:blur={updateStreamerName}
					class="input input-bordered input-sm w-full bg-base-100/60 focus:border-primary focus:outline-none"
				/>
			</FormField>
			<FormField label="Moderator Cam">
				<input
					type="url"
					placeholder="https://vdo.ninja/?view=..."
					bind:value={broadcasterUrl}
					on:blur={updateCamUrl}
					class="input input-bordered input-sm w-full bg-base-100/60 focus:border-primary focus:outline-none"
				/>
			</FormField>
		</GroupBox>
	</div>
</div>
