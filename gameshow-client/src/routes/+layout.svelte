<script lang="ts">
	import {
		answerRightSound,
		answerSoundVolume,
		answerWrongSound,
		buzzerLastSecondSound,
		buzzerSecondsSound,
		buzzerSecondsVolume,
		buzzerSound,
		buzzerSoundVolume,
		levelUpSound,
		levelUpSoundVolume,
		ingameSound1,
		ingameSound2,
		ingameSound3,
		ingameSound4,
		ingameSound5,
		ingameSoundVolume,
		nextGameSound,
		nextGameSoundVolume
	} from '$lib/stores/AudioStore';
	import buzzerSoundFile from '$lib/assets/buzzer.mp3';
	import buzzerSecondsSoundFile from '$lib/assets/buzzerSeconds.wav';
	import buzzerLastSecondsSoundFile from '$lib/assets/buzzerLastSecond.wav';
	import answerRightSoundFile from '$lib/assets/right_answer.wav';
	import answerWrongSoundFile from '$lib/assets/wrong_answer.wav';
	import ingameSoundFile1 from '$lib/assets/ingame_track_1.mp3';
	import ingameSoundFile2 from '$lib/assets/ingame_track_2.mp3';
	import ingameSoundFile3 from '$lib/assets/ingame_track_3.mp3';
	import ingameSoundFile4 from '$lib/assets/ingame_track_4.wav';
	import ingameSoundFile5 from '$lib/assets/ingame_track_5.wav';
	import nextGameSoundFile from '$lib/assets/nextGame.mp3';
	import levelUpSoundFile from '$lib/assets/levelUpSound.mp3';
	import App from '$lib/services/GameManager';
	import '../app.css';
	import { isBuzzerLocked } from '$lib/stores/BuzzerStore';
	import { isGamemaster, isLoggedIn } from '$lib/stores/CredentialStore';
	import { Sound } from '$lib/components/sounds/Sound';

	$buzzerSound = new Sound(buzzerSoundFile, buzzerSoundVolume);
	$buzzerSecondsSound = new Sound(buzzerSecondsSoundFile, buzzerSecondsVolume);
	$buzzerLastSecondSound = new Sound(buzzerLastSecondsSoundFile, buzzerSecondsVolume);
	$answerRightSound = new Sound(answerRightSoundFile, answerSoundVolume);
	$answerWrongSound = new Sound(answerWrongSoundFile, answerSoundVolume);
	$nextGameSound = new Sound(nextGameSoundFile, nextGameSoundVolume);
	$ingameSound1 = new Sound(ingameSoundFile1, ingameSoundVolume, 0.3, { loop: true });
	$ingameSound2 = new Sound(ingameSoundFile2, ingameSoundVolume, 0, { loop: true });
	$ingameSound3 = new Sound(ingameSoundFile3, ingameSoundVolume, -0.05, { loop: true });
	$ingameSound4 = new Sound(ingameSoundFile4, ingameSoundVolume, -0.05, { loop: true });
	$ingameSound5 = new Sound(ingameSoundFile5, ingameSoundVolume, -0.05, { loop: true });
	$levelUpSound = new Sound(levelUpSoundFile, levelUpSoundVolume);

	/** True while the user is typing, so space belongs to the field. */
	function isTyping(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;

		if (!element) {
			return false;
		}

		return (
			element.isContentEditable ||
			['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) ||
			// Space also activates a focused button; buzzing as well would fire twice.
			element.tagName === 'BUTTON'
		);
	}

	function keyDown(e: KeyboardEvent) {
		if (e.code !== 'Space' && e.keyCode !== 32) {
			return;
		}

		if ($isBuzzerLocked || $isGamemaster || !$isLoggedIn) {
			return;
		}

		if (isTyping(e.target)) {
			return;
		}

		// Nothing is connected on the login page; emitting there used to throw.
		const socket = App.getInstance().Socket;

		if (!socket) {
			return;
		}

		e.preventDefault();
		socket.emit('PLAYER_BUZZED', Date.now());
	}

	function beforeUnload(eventargs: BeforeUnloadEvent) {
		// Navigating away during unload is pointless; just close the socket so
		// the server starts the grace period straight away.
		App.getInstance().closeConnection();
	}
</script>

<svelte:window on:keydown={keyDown} on:beforeunload={beforeUnload} />

<div class="min-h-screen bg-base-100 text-base-content">
	<slot />
</div>
