import { buzzers, isBuzzerLocked } from '$lib/stores/BuzzerStore';
import { controls, gamePoints } from '$lib/stores/gamemaster/PlayerStore';
import {
	answerRightSound,
	answerWrongSound,
	ingameSound1,
	ingameSound2,
	ingameSound3,
	ingameSound4,
	ingameSound5,
	levelUpSound,
} from '$lib/stores/AudioStore';
import { get, type Readable } from 'svelte/store';
import { gameMasterStreamerName, gamemasterCamLink } from '$lib/stores/GameStore';
import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';
import type { Sound } from '$lib/components/sounds/Sound';
import type { AppSocket } from '$services/GameManager';

/**
 * Client-side counterpart of the server's ShowManager: buzzer, control,
 * scoreboard and sound. Everything here is true across the whole show rather
 * than belonging to any one game, which is why it is not a game module.
 */
export class ShowEventHandler {
	private readonly socket: AppSocket;
	private playingSounds: GameMasterAudioType[] = [];

	public constructor(socket: AppSocket) {
		this.socket = socket;
	}

	public registerEvents(): void {
		this.socket
			.on('BUZZER_LOCKED', () => isBuzzerLocked.set(true))
			.on('BUZZER_RELEASED', () => {
				isBuzzerLocked.set(false);
				buzzers.clearBuzzing();
			})
			.on('GAME_POINTS_CHANGED', (playerId, points) =>
				gamePoints.updatePoints(playerId, null, points),
			)
			.on('SHOW_POINTS_CHANGED', (playerId, points) =>
				gamePoints.updatePoints(playerId, points, null),
			)
			.on('PLAYER_BUZZED', (playerId, time) => buzzers.playerBuzzed(playerId, time))
			.on('SOUND_STARTED', (sound) =>
				this.playSound(
					sound,
					sound == GameMasterAudioType.SUCCESS_SOUND || sound == GameMasterAudioType.GAME_FINISHED,
				),
			)
			.on('SOUND_STOPPED', (sound) => this.stopSound(sound))
			.on('GAMEMASTER_CAM_LINK_SET', (link) => gamemasterCamLink.set(link))
			.on('STREAMER_NAME_SET', (name) => gameMasterStreamerName.set(name))
			.on('PLAYER_CONTROL_GIVEN', (playerId) => controls.giveControl(playerId))
			.on('PLAYER_CONTROL_TAKEN', (playerId) => controls.removeControl(playerId));
	}

	private playSound(soundType: GameMasterAudioType, stopOthers: boolean): void {
		if (stopOthers) {
			// stopSound knows how to stop a whole family of tracks. Going through
			// getAudioByType here would pick a *random* music track and stop that
			// one instead of the one actually playing.
			[...this.playingSounds].forEach((type) => this.stopSound(type));

			this.playingSounds = [];
		}

		if (this.playingSounds.find((x) => x == soundType)) {
			return;
		}

		if (soundType == GameMasterAudioType.GAME_MUSIC) {
			this.playingSounds.push(soundType);
		}

		this.getAudioByType(soundType).play();
	}

	private stopSound(soundType: GameMasterAudioType) {
		switch (soundType) {
			case GameMasterAudioType.GAME_MUSIC:
				this.ingameTracks().forEach((track) => get(track).stop());
				break;
			default:
				this.getAudioByType(soundType).stop();
				break;
		}

		this.playingSounds = this.playingSounds.filter((x) => x != soundType);
	}

	private ingameTracks(): Readable<Sound>[] {
		return [ingameSound1, ingameSound2, ingameSound3, ingameSound4, ingameSound5];
	}

	private getAudioByType(soundType: GameMasterAudioType): Sound {
		if (soundType == GameMasterAudioType.GAME_MUSIC) {
			const tracks = this.ingameTracks();
			return get(tracks[Math.floor(Math.random() * tracks.length)]);
		}

		switch (soundType) {
			case GameMasterAudioType.WRONG_SOUND:
				return get(answerWrongSound);
			case GameMasterAudioType.SUCCESS_SOUND:
				return get(answerRightSound);
			case GameMasterAudioType.GAME_FINISHED:
				return get(levelUpSound);
			//TODO: Add Other Sounds
			default:
				throw new Error(`Unknown sound type: ${soundType}`);
		}
	}
}
