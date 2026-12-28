<script lang="ts">
	import GroupBox from '$lib/components/groupBox/GroupBox.svelte';
	import App from '$lib/services/GameManager';
	import { GameMasterAudioType } from 'gameshow-lib/enum/GameMasterAudioType';
	import Icon from '@iconify/svelte';

	interface SoundItem {
		type: GameMasterAudioType;
		name: string;
		icon: string;
		tone: 'success' | 'error' | 'accent';
	}

	const sounds: SoundItem[] = [
		{
			type: GameMasterAudioType.SUCCESS_SOUND,
			name: 'Richtige Antwort',
			icon: 'mdi:check-circle-outline',
			tone: 'success'
		},
		{
			type: GameMasterAudioType.WRONG_SOUND,
			name: 'Falsche Antwort',
			icon: 'mdi:close-circle-outline',
			tone: 'error'
		},
		{
			type: GameMasterAudioType.GAME_FINISHED,
			name: 'Punkte bekommen',
			icon: 'mdi:plus',
			tone: 'success'
		},
		{
			type: GameMasterAudioType.GAME_MUSIC,
			name: 'Spielmusik',
			icon: 'mdi:music-note-outline',
			tone: 'accent'
		}
	];

	const tones = {
		success: 'text-success bg-success/12 ring-success/25',
		error: 'text-error bg-error/12 ring-error/25',
		accent: 'text-accent bg-accent/12 ring-accent/25'
	} as const;

	function playSound(type: GameMasterAudioType) {
		App.getInstance().requireSocket().emit('PLAY_SOUND', type);
	}

	function stopSound(type: GameMasterAudioType) {
		App.getInstance().requireSocket().emit('STOP_SOUND', type);
	}
</script>

<GroupBox title="Sounds" subtitle="Wird auf allen Bildschirmen abgespielt">
	<div class="flex flex-col gap-2">
		{#each sounds as item (item.type)}
			<div
				class="flex items-center gap-3 rounded-box border border-base-content/10 bg-base-100/50 p-3"
			>
				<div
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn ring-1 {tones[
						item.tone
					]}"
				>
					<Icon icon={item.icon} width="20" />
				</div>

				<span class="min-w-0 flex-1 truncate font-medium">{item.name}</span>

				<div class="join">
					<button
						class="btn btn-success join-item btn-sm gap-1.5 normal-case"
						on:click={() => playSound(item.type)}
					>
						<Icon icon="mdi:play" width="16" />
						Play
					</button>
					<button
						class="btn btn-ghost join-item btn-sm gap-1.5 normal-case"
						on:click={() => stopSound(item.type)}
					>
						<Icon icon="mdi:stop" width="16" />
						Stop
					</button>
				</div>
			</div>
		{/each}
	</div>
</GroupBox>
