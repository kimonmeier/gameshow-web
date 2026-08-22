<script lang="ts">
	import type { PlayerModel } from '$lib/models/Player';
	import App from '$lib/services/GameManager';
	import { controls } from '$lib/stores/gamemaster/PlayerStore';
	import Icon from '@iconify/svelte';

	export let player: PlayerModel;

	function lockControls() {
		App.getInstance().requireSocket().emit('TAKE_PLAYER_CONTROL', player.id);
	}

	function releaseControls() {
		App.getInstance().requireSocket().emit('GIVE_PLAYER_CONTROL', player.id);
	}

	$: hasControl = $controls.find((x) => x == player.id) != null;
</script>

<div
	class="flex items-center gap-3 rounded-box border p-2.5 transition-colors {hasControl
		? 'border-success/35 bg-success/10'
		: 'border-base-content/10 bg-base-100/50'}"
>
	<span
		class="inline-block h-2 w-2 shrink-0 rounded-full {hasControl
			? 'bg-success shadow-[0_0_10px_2px] shadow-success/50'
			: 'bg-base-content/25'}"
	/>
	<span class="min-w-0 flex-1 truncate font-medium">{player.name}</span>

	<div class="join">
		<button
			class="btn join-item btn-xs gap-1 normal-case {hasControl ? 'btn-ghost' : 'btn-success'}"
			disabled={hasControl}
			on:click={releaseControls}
		>
			<Icon icon="mdi:lock-open-variant-outline" width="14" />
			Freigeben
		</button>
		<button
			class="btn join-item btn-xs gap-1 normal-case {hasControl ? 'btn-error' : 'btn-ghost'}"
			disabled={!hasControl}
			on:click={lockControls}
		>
			<Icon icon="mdi:lock-outline" width="14" />
			Sperren
		</button>
	</div>
</div>
