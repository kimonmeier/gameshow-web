import type { PlayerId } from '../../OpaqueTypes';
import { GameMasterAudioType } from '../../enum/GameMasterAudioType';
import { ShowScreen } from '../../enum/ShowScreen';

/// These events are sent by the client and executed on the server
export interface GenericClientToServerEvents {
	/// Event triggered when a player attempts to connect to the server
	/// @param name - The name of the player trying to connect
	/// @param link - A link associated with the player (e.g., profile link)
	/// @param callback - A callback function to handle the player ID once the connection is established
	PLAYER_CONNECTING: (
		name: string,
		link: string,
		callback: (playerId: PlayerId | undefined, rejoinToken: string) => void,
	) => void;

	/// Event a returning client sends to reclaim its seat after a drop
	/// @param rejoinToken - Token handed out when the player first connected
	/// @param callback - Receives the player id, or undefined if the token expired
	PLAYER_REJOINING: (
		rejoinToken: string,
		callback: (playerId: PlayerId | undefined) => void,
	) => void;

	/// Event to change the game points for a specific player
	/// @param id - The ID of the player whose points are being changed
	/// @param points - The new points value for the player
	CHANGE_GAME_POINTS: (id: PlayerId, points: number) => void;

	/// Event to change the show points for a specific player
	/// @param id - The ID of the player whose show points are being changed
	/// @param points - The new show points value for the player
	CHANGE_SHOW_POINTS: (id: PlayerId, points: number) => void;

	/// Event to give control to a specific player
	/// @param id - The ID of the player being given control
	GIVE_PLAYER_CONTROL: (id: PlayerId) => void;

	/// Event to take control away from a specific player
	/// @param id - The ID of the player whose control is being taken away
	TAKE_PLAYER_CONTROL: (id: PlayerId) => void;

	/// Event to set the name of the streamer
	/// @param name - The name of the streamer
	SET_STREAMER_NAME: (name: string) => void;

	/// Event to set the camera link of the streamer
	/// @param link - The camera link of the streamer
	SET_STREAMER_CAM_LINK: (link: string) => void;

	/// Event to lock the buzzer, preventing players from buzzing in
	LOCK_BUZZER: () => void;

	/// Event to release the buzzer, allowing players to buzz in
	RELEASE_BUZZER: () => void;

	/// Event to start the show with a specified number of points needed to win
	/// @param pointsNeededToWin - The number of points needed to win the show
	START_SHOW: (pointsNeededToWin: number) => void;

	/// Event to play a sound specified by the GameMasterAudioType
	/// @param sound - The type of sound to play
	PLAY_SOUND: (sound: GameMasterAudioType) => void;

	/// Event to stop a sound specified by the GameMasterAudioType
	/// @param sound - The type of sound to stop
	STOP_SOUND: (sound: GameMasterAudioType) => void;

	/// Expert override: force every client onto a specific screen.
	/// Escape hatch for a moderator when the show state is wedged.
	/// @param screen - The screen to switch to
	/// @param gameId - Required when switching to the in-game screen
	FORCE_SCREEN: (screen: ShowScreen, gameId?: string) => void;

	/// Expert override: end the running game now and announce the winner.
	FORCE_FINISH_GAME: () => void;

	/// Expert override: re-send the full state snapshot to every client, to
	/// re-sync anyone whose UI has drifted.
	FORCE_STATE_SYNC: () => void;

	/// Event triggered when a player buzzes in
	/// @param time - The time at which the player buzzed in
	PLAYER_BUZZED: (time: number) => void;
}
