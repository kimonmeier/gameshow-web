import { view, type ClientGame } from 'gameshow-sdk/client';
import Gamemaster from './Gamemaster.svelte';
import Stage from './Stage.svelte';

export default {
	apiVersion: 1,
	tall: true,
	stage: view(Stage),
	gamemaster: view(Gamemaster),
} satisfies ClientGame;
