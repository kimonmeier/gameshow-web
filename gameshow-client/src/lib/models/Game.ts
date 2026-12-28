import type { ComponentType } from 'svelte';
import { ShowScreen } from 'gameshow-lib/enum/ShowScreen';
import type { GameLayout } from 'gameshow-lib/enum/GameLayout';
import type { GameId } from 'gameshow-lib/OpaqueTypes';

export interface GameScreenPauseInfo {
	type: ShowScreen.PAUSE;
}

export interface GameScreenWinnerInfo {
	type: ShowScreen.WINNER_SCREEN;
	playerId: string;
}

export interface GameScreenNextGameInfo {
	type: ShowScreen.NEXT_GAME;
	gameName: string;
	gameNumber: number;
}

export interface GameScreenShowPointsInfo {
	type: ShowScreen.SHOW_POINTS;
	playerId: string;
}

export interface GameScreenIngameInfo {
	type: ShowScreen.INGAME;
	/** Id of the running game module. */
	game: GameId;
	component: ComponentType;
	/** How each player's score is drawn on the player cards during this game. */
	pointLayout: GameLayout;
	/** Number of pips to draw when pointLayout is POINTS_MAX. */
	maxPoints: number;
}

export type GameScreenInfo =
	| GameScreenPauseInfo
	| GameScreenWinnerInfo
	| GameScreenNextGameInfo
	| GameScreenShowPointsInfo
	| GameScreenIngameInfo;
