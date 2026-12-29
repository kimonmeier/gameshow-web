<script lang="ts">
	import type { CameraStream } from 'gameshow-lib/camera';
	import { choice, own, startCamera, stopCamera } from '../camera.svelte';
	import DevicePicker from './DevicePicker.svelte';

	/** Kamera nachträglich wählen oder wechseln, etwa wenn sie ausfällt. */
	let { stream }: { stream: CameraStream } = $props();
	let dialog = $state<HTMLDialogElement>();
	let open = $state(false);

	function show() {
		// Manche Kameras lassen sich nur einmal gleichzeitig benutzen, auch für die Vorschau.
		stopCamera();
		open = true;
		dialog?.showModal();
	}
	function close() {
		open = false;
		startCamera(stream);
	}
</script>

<button type="button" class="small" onclick={show}>
	{choice.camera ? 'Kamera wechseln' : 'Kamera auswählen'}
</button>
{#if own.status === 'failed'}<span class="error">Kamera sendet nicht</span>{/if}
<dialog bind:this={dialog} onclose={close}>
	<h2>Kamera und Mikrofon</h2>
	{#if open}<DevicePicker />{/if}
	<button type="button" class="main" onclick={() => dialog?.close()}>Fertig</button>
</dialog>

<style>
	dialog {
		width: min(38rem, 94vw);
		padding: 1.4rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--text);
	}
	dialog[open] {
		display: grid;
		gap: 1.2rem;
	}
	dialog::backdrop {
		background: #0f0d17c0;
	}
	span {
		align-self: center;
		font-size: 0.9rem;
	}
</style>
