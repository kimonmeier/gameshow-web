import { view, type ClientGame } from 'gameshow-sdk/client';
import Gamemaster from './Gamemaster.svelte';
import Stage from './Stage.svelte';

export default {
	apiVersion: 1,
	stage: view(Stage),
	tall: true,
	gamemaster: view(Gamemaster),
} satisfies ClientGame;
