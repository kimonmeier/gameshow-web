<script lang="ts">
	import type { ShowView } from 'gameshow-lib/protocol';
	import CameraView from './CameraView.svelte';

	/** Der Gamemaster ist immer im Bild, mit gelbem Rahmen. Diesen Platz vergibt die App. */
	let { view }: { view: ShowView } = $props();
</script>

<div class="gamemaster" data-gamemaster>
	<CameraView
		name={view.gamemaster.name}
		stream={view.gamemaster.camera}
		status={view.gamemaster.cameraStatus}
		link={view.gamemaster.link}
		silent={view.role === 'gamemaster' || !view.appAudio}
	/>
</div>

<style>
	.gamemaster {
		width: 100%;
		height: 100%;
		overflow: hidden;
		border: 4px solid var(--gold);
		border-radius: 1.1rem;
		box-shadow: 0 0 26px -6px #fcd34d99;
	}
</style>
