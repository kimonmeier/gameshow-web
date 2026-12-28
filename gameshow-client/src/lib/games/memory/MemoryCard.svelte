<script lang="ts">
	import Icon from '@iconify/svelte';
	import App from '$lib/services/GameManager';
	import {
		matchedCards,
		memorySlots,
		openCards,
		positionKey,
		revealedIcons,
		samePosition
	} from './stores';
	import { controls } from '$lib/stores/gamemaster/PlayerStore';
	import { currentPlayerId } from '$lib/stores/CredentialStore';

	export let x: number;
	export let y: number;

	function onClicked() {
		if (!isInteractive) {
			return;
		}

		App.getInstance().requireSocket().emit('CLICK_CARD', { x, y });
	}

	$: position = { x, y };
	$: slot = $memorySlots.find((entry) => samePosition(entry.position, position));
	// The icon exists only once the server has revealed this card.
	$: icon = $revealedIcons[positionKey(position)];
	$: isOpened = $openCards.some((card) => samePosition(card, position));
	$: isMatched = $matchedCards.some((card) => samePosition(card, position));
	$: hasControl = $controls.find((id) => id == $currentPlayerId) != null;
	$: isInteractive = hasControl && !isOpened && !isMatched && slot != undefined;
	$: isFaceUp = isOpened || isMatched;
</script>

<div class="card-slot h-full w-full">
	<button
		type="button"
		disabled={!isInteractive}
		aria-label="Karte {slot?.label ?? '?'}"
		class="card-inner {isFaceUp ? 'is-flipped' : ''} {isInteractive
			? 'cursor-pointer hover:-translate-y-1'
			: 'cursor-default'}"
		on:click={onClicked}
	>
		<!-- Back: what the player sees before the card is turned. The number and
		     icons are sized in container-query units so they track the card as the
		     board scales to the stage. -->
		<span
			class="card-face card-number rounded-box border border-primary/30 bg-gradient-to-br from-primary/25 to-secondary/20 font-bold text-primary-content/85 shadow-lg backdrop-blur-sm"
		>
			{#if slot}
				{slot.label}
			{:else}
				<Icon icon="mdi:brain" class="card-icon opacity-40" />
			{/if}
		</span>

		<!-- Front: revealed icon. -->
		<span
			class="card-face card-back rounded-box border shadow-lg {isMatched
				? 'border-success/50 bg-success/15 text-success'
				: 'border-base-content/15 bg-base-100 text-base-content'}"
		>
			{#if icon}
				<Icon {icon} class="card-icon" />
			{/if}
		</span>
	</button>
</div>

<style>
	.card-slot {
		perspective: 1000px;
		/* Makes cqmin below resolve against one card, so its contents scale
		   with the board instead of staying at a fixed pixel size. */
		container-type: size;
	}

	/* ~34% of the card's short side, with sane bounds for tiny/huge boards. */
	.card-number {
		font-size: clamp(0.85rem, 34cqmin, 4.5rem);
		line-height: 1;
	}

	/* :global because the svg is rendered by <Icon>, so it never receives this
	   component's scoping attribute. Kept under .card-slot to stay local. */
	.card-slot :global(.card-icon) {
		width: 68cqmin;
		height: 68cqmin;
	}

	.card-inner {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		transition:
			transform 0.55s cubic-bezier(0.22, 1, 0.36, 1),
			translate 0.2s ease;
	}

	.is-flipped {
		transform: rotateY(180deg);
	}

	.card-face {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		backface-visibility: hidden;
	}

	.card-back {
		transform: rotateY(180deg);
	}
</style>
