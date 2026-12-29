<script lang="ts">
	import { choice, saveChoice } from '../camera.svelte';

	/** Kamera und Mikrofon wählen, mit Vorschau. `optional`: Mitspielen ohne Kamera geht. */
	let { ready = $bindable(false) }: { ready?: boolean } = $props();

	let cameras = $state<string[]>([]);
	let microphones = $state<string[]>([]);
	let problem = $state('');
	let video = $state<HTMLVideoElement>();
	let level = $state(0);
	let asked = $state(false);

	async function list() {
		const devices = await navigator.mediaDevices.enumerateDevices();
		const labels = (kind: MediaDeviceKind) => [
			...new Set(
				devices
					.filter(
						(d) => d.kind === kind && d.label && !/^(default|communications)$/.test(d.deviceId),
					)
					.map((d) => d.label),
			),
		];
		cameras = labels('videoinput');
		microphones = labels('audioinput');
		return devices;
	}

	async function open() {
		asked = true;
		problem = '';
		try {
			// Erst mit der Erlaubnis verrät der Browser die Namen der Geräte.
			const first = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
			first.getTracks().forEach((track) => track.stop());
		} catch {
			problem = 'Kein Zugriff auf Kamera oder Mikrofon. Sind sie angeschlossen und erlaubt?';
		}
		await list();
		if (choice.camera && !cameras.includes(choice.camera)) {
			problem = `«${choice.camera}» ist nicht angeschlossen.`;
			choice.camera = null;
		}
		if (choice.microphone && !microphones.includes(choice.microphone)) choice.microphone = null;
		choice.camera ??= cameras[0] ?? null;
		choice.microphone ??= microphones[0] ?? null;
	}

	$effect(() => {
		if (choice.camera && !asked) void open();
	});

	$effect(() => {
		saveChoice();
		ready = !!choice.camera;
		const { camera, microphone } = choice;
		if (!asked || !video || (!camera && !microphone)) return;

		let stopped = false;
		let stream: MediaStream | undefined;
		let context: AudioContext | undefined;
		let timer: ReturnType<typeof setInterval>;

		void (async () => {
			const devices = await list();
			const id = (kind: MediaDeviceKind, label: string | null) =>
				devices.find((d) => d.kind === kind && d.label === label)?.deviceId;
			const videoId = id('videoinput', camera);
			const audioId = id('audioinput', microphone);
			try {
				stream = await navigator.mediaDevices.getUserMedia({
					video: videoId ? { deviceId: { exact: videoId }, width: 640 } : false,
					audio: audioId ? { deviceId: { exact: audioId } } : false,
				});
			} catch {
				problem = 'Die Kamera ist blockiert. Benutzt sie gerade ein anderes Programm?';
				return;
			}
			if (stopped) return stream.getTracks().forEach((track) => track.stop());
			if (video) video.srcObject = stream;
			if (stream.getAudioTracks().length) {
				context = new AudioContext();
				const analyser = context.createAnalyser();
				context.createMediaStreamSource(stream).connect(analyser);
				const data = new Uint8Array(analyser.fftSize);
				timer = setInterval(() => {
					analyser.getByteTimeDomainData(data);
					level = Math.min(Math.max(...data.map((v) => Math.abs(v - 128))) / 60, 1);
				}, 80);
			}
		})();

		return () => {
			stopped = true;
			clearInterval(timer);
			stream?.getTracks().forEach((track) => track.stop());
			void context?.close();
		};
	});
</script>

<div class="picker">
	<div class="preview">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={video} autoplay muted playsinline hidden={!choice.camera}></video>
		{#if !choice.camera}<span class="muted">Kein Bild</span>{/if}
	</div>
	<div class="fields">
		{#if !asked}
			<p class="muted">Dein Bild geht mit dem Beitreten automatisch auf Sendung.</p>
			<button type="button" onclick={open}>Kamera auswählen</button>
		{:else}
			<label>
				Kamera
				<select bind:value={choice.camera}>
					{#each cameras as camera (camera)}<option value={camera}>{camera}</option>{/each}
					<option value={null}>Ohne Kamera</option>
				</select>
			</label>
			<label>
				Mikrofon
				<select bind:value={choice.microphone}>
					{#each microphones as mic (mic)}<option value={mic}>{mic}</option>{/each}
					<option value={null}>Ohne Mikrofon</option>
				</select>
			</label>
			<div class="level" aria-hidden="true"><i style="width: {level * 100}%"></i></div>
		{/if}
		{#if problem}<p class="error">{problem}</p>{/if}
	</div>
</div>

<style>
	.picker {
		display: grid;
		grid-template-columns: 13rem minmax(0, 1fr);
		gap: 1rem;
	}
	.preview {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: 0.8rem;
		background: #0b0912;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform: scaleX(-1);
	}
	.fields {
		display: grid;
		gap: 0.6rem;
		align-content: start;
	}
	.level {
		height: 0.35rem;
		overflow: hidden;
		border-radius: 1rem;
		background: var(--panel-2);
	}
	i {
		display: block;
		height: 100%;
		background: var(--good);
	}
	@media (max-width: 560px) {
		.picker {
			grid-template-columns: 1fr;
		}
	}
</style>
