<script lang="ts">
	import { currentPlayerId } from '$lib/stores/CredentialStore';
	import { controls } from '$lib/stores/gamemaster/PlayerStore';
	import { kartenkunde } from './manager';
	import { isRoundOpen, myGuess, playersLockedIn } from './stores';
	import Icon from '@iconify/svelte';

	$: hasControl = $controls.find((x) => x == $currentPlayerId) != null;
	$: hasLockedIn = $playersLockedIn.find((x) => x == $currentPlayerId) != null;
	$: canLockIn = hasControl && $isRoundOpen && $myGuess != null && !hasLockedIn;

	function lockIn() {
		if (!canLockIn) {
			return;
		}

		kartenkunde().lockIn();
	}
</script>

<div class="flex w-full flex-col items-center gap-2">
	<button
		disabled={!canLockIn}
		class="btn btn-lg w-full gap-2 normal-case {hasLockedIn
			? 'btn-success'
			: 'btn-primary shadow-glow'}"
		on:click={lockIn}
	>
		<Icon icon={hasLockedIn ? 'mdi:check-circle-outline' : 'mdi:map-marker-check-outline'} width="24" />
		{hasLockedIn ? 'Eingeloggt!' : 'Einloggen!'}
	</button>

	{#if hasControl && $isRoundOpen && $myGuess == null}
		<p class="text-center text-xs text-base-content/45">Setze zuerst deinen Marker auf der Karte.</p>
	{/if}
</div>
