<script lang="ts">
	import { phoneUrl, type CameraStream } from 'gameshow-lib/camera';
	import { toDataURL } from 'qrcode';

	let { stream }: { stream: CameraStream } = $props();
</script>

<aside class="panel">
	<h3>Raumkamera</h3>
	{#await toDataURL(phoneUrl(stream), { margin: 1, width: 180 }) then code}
		<img src={code} alt="QR-Code für die Raumkamera" width="180" height="180" />
	{/await}
	<p class="muted">
		Scanne den Code mit dem Handy und stelle es seitlich hin. Hände und Bildschirm müssen zu sehen
		sein.
	</p>
</aside>

<style>
	aside {
		position: fixed;
		top: 1rem;
		right: 1rem;
		width: 15rem;
		gap: 0.6rem;
		justify-items: center;
		text-align: center;
	}
	img {
		border-radius: 0.6rem;
	}
	p {
		font-size: 0.9rem;
	}
</style>
