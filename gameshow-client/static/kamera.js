// Hält die Übertragung über vdo.ninja am Laufen und meldet, ob sie steht.
const params = new URLSearchParams(location.search);
const src = params.get('src') ?? '';
const label = params.get('kamera') ?? '';

const report = (status) => {
	window.gameshow?.cameraStatus?.(status);
	if (parent !== window) parent.postMessage({ kamera: status }, location.origin);
};

let live = false;
let timer;

function start() {
	live = false;
	report('starting');
	document.querySelector('iframe')?.remove();
	const frame = document.createElement('iframe');
	frame.allow = 'camera; microphone; autoplay';
	frame.src = src;
	document.body.append(frame);
	// Als „läuft“ zählt nur ein gesendetes Bild. Bleibt es aus, blockiert meist ein anderes Programm.
	clearTimeout(timer);
	timer = setTimeout(() => !live && report('failed'), 10_000);
}

if (new URL(src).origin === 'https://vdo.ninja') {
	addEventListener('message', (event) => {
		// Bei Störungen leitet vdo.ninja auf seinen Ausweichserver um.
		if (!/^https:\/\/([\w-]+\.)?vdo\.ninja$/.test(event.origin)) return;
		if (event.data?.action === 'push-video-track') {
			live = true;
			clearTimeout(timer);
			report('live');
		}
	});

	// Ausgesteckt und wieder eingesteckt.
	let present = true;
	navigator.mediaDevices.addEventListener('devicechange', async () => {
		const devices = await navigator.mediaDevices.enumerateDevices();
		const found = devices.some((d) => d.kind === 'videoinput' && d.label === label);
		if (found === present) return;
		present = found;
		if (found) start();
		else {
			live = false;
			report('failed');
		}
	});
	start();
}
