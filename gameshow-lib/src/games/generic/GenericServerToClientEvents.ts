import { GameLayout } from '../../enum/GameLayout';
import type { PlayerId } from '../../OpaqueTypes';
import type { PlayerColorIndex } from '../../PlayerColor';
import { GameMasterAudioType } from '../../enum/GameMasterAudioType';
import { ShowScreen } from '../../enum/ShowScreen';
import type { ShowSnapshot } from '../../models/ShowSnapshot';

/// These events are sent by the server and executed on the client
export interface GenericServerToClientEvents {
	/// Player joined event, triggered when a player joins the game
	/// @param id - The unique identifier of the player
	/// @param name - The name of the player
	/// @param link - A link associated with the player (e.g., profile link)
	/// @param colorIndex - The player's colour slot for the whole show. Always
	/// sent explicitly: connectionStateRecovery appends an offset to broadcasts,
	/// so an optional trailing parameter would pick that string up instead.
	PLAYER_JOINED: (
		id: PlayerId,
		name: string,
		link: string,
		colorIndex: PlayerColorIndex,
	) => void;

	/// Sent once to a joining or reconnecting client: the current state of the
	/// show in a single message, instead of replaying every event that ever
	/// happened. Late joiners must not re-trigger sounds and animations.
	/// @param snapshot - Roster, scores, screen and per-game state
	STATE_SYNC: (snapshot: ShowSnapshot) => void;

	/// A player dropped but still holds their seat and score
	/// @param id - The unique identifier of the player
	PLAYER_DISCONNECTED: (id: PlayerId) => void;

	/// A player returned within the grace period
	/// @param id - The unique identifier of the player
	PLAYER_RECONNECTED: (id: PlayerId) => void;

	/// Player left event, triggered when a player leaves the game
	/// @param id - The unique identifier of the player
	PLAYER_LEFT: (id: PlayerId) => void;

	/// Game points changed event, triggered when the points of the current game change
	/// @param id - The unique identifier of the player
	/// @param points - The new points of the player
	GAME_POINTS_CHANGED: (id: PlayerId, points: number) => void;

	/// Show points changed event, triggered when the points of the gameshow change
	/// @param id - The unique identifier of the player
	/// @param points - The new points of the player
	SHOW_POINTS_CHANGED: (id: PlayerId, points: number) => void;

	/// Give player control event, triggered to give control to a player
	/// @param id - The unique identifier of the player
	PLAYER_CONTROL_GIVEN: (id: PlayerId) => void;

	/// Take player control event, triggered to take control from a player
	/// @param id - The unique identifier of the player
	PLAYER_CONTROL_TAKEN: (id: PlayerId) => void;

	/// Player buzzer event, triggered when a player presses a buzzer
	/// @param id - The unique identifier of the player
	/// @param time - The time when the buzzer was pressed
	PLAYER_BUZZED: (id: PlayerId, time: number) => void;

	/// Lock buzzer event, triggered to lock the buzzer
	BUZZER_LOCKED: () => void;

	/// Release buzzer event, triggered to release the buzzer
	BUZZER_RELEASED: () => void;

	/// Start sound event, triggered to start playing a sound
	/// @param sound - The type of sound to be played
	SOUND_STARTED: (sound: GameMasterAudioType) => void;

	/// Stop sound event, triggered to stop playing a sound
	/// @param sound - The type of sound to be stopped
	SOUND_STOPPED: (sound: GameMasterAudioType) => void;

	/// Set streamer name event, triggered to set the name of the streamer
	/// @param name - The name of the streamer
	STREAMER_NAME_SET: (name: string) => void;

	/// Set gamemaster camera link event, triggered to set the link for the gamemaster's camera
	/// @param link - The link to the gamemaster's camera
	GAMEMASTER_CAM_LINK_SET: (link: string) => void;

	CHANGE_LAYOUT: (layout: GameLayout) => void;

	CHANGE_SCREEN: (screen: ShowScreen) => void;

	/// A game went on air. Every client switches to its screen; without this the
	/// gamemaster's browser was the only one that changed.
	/// @param gameId - Id of the game module now running
	/// @param gameNumber - Which game of the show this is (1-based)
	/// @param immediate - Skip the title card. Used by expert overrides, where
	/// a moderator wants the board on screen now rather than in ten seconds.
	/// Always pass `immediate` explicitly: connectionStateRecovery appends an
	/// offset argument to broadcasts, so an optional trailing parameter would
	/// pick that string up instead and read as `true`.
	GAME_SCREEN_STARTED: (gameId: string, gameNumber: number, immediate: boolean) => void;

	/// Announces the winner of the game that just finished
	/// @param playerId - The unique identifier of the winning player
	/// @param pointsAwarded - Show points credited to the winner for this game
	PLAYER_WON_CURRENT_GAME: (playerId: PlayerId, pointsAwarded: number) => void;

	/// The game finished with no single leader; the gamemaster decides what happens next
	GAME_ENDED_IN_DRAW: () => void;

	/// A player reached the show's target score and has won the whole show
	/// @param playerId - The unique identifier of the winning player
	SHOW_WON: (playerId: PlayerId) => void;

	/// The show has begun
	/// @param pointsNeededToWin - Show points a player needs to win the whole show
	SHOW_STARTED: (pointsNeededToWin: number) => void;
}
