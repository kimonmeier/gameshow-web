import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Beim Entwickeln liefert Vite die Oberfläche, alles andere kommt vom Show-Server.
const server = `http://127.0.0.1:${process.env.GAMESHOW_SERVER_PORT ?? '3001'}`;
const proxy = {
	'/socket.io': { target: server, ws: true },
	...Object.fromEntries(['/api', '/spiele', '/geheim', '/bilder'].map((path) => [path, server])),
};

export default defineConfig({
	plugins: [sveltekit()],
	server: { fs: { allow: ['..'] }, proxy },
	preview: { proxy },
});
