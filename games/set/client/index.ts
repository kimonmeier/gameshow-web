import { view, type ClientGame } from 'gameshow-sdk/client';
import Gamemaster from './Gamemaster.svelte';
import Stage from './Stage.svelte';

export default {
	apiVersion: 1,
	stage: view(Stage),
	// Die Karten füllen das Bild, die Kameras liegen an den Seiten.
	tall: true,
	gamemaster: view(Gamemaster),
} satisfies ClientGame;
