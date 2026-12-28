import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Which port gameshow-server listens on. Keep this and the server's PORT in
// step; overriding both lets a second instance run alongside the first.
const SERVER_PORT = process.env.GAMESHOW_SERVER_PORT ?? '3001';

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		cors: false,
		fs: {
			allow: ['..'],
		},
		headers: {
			'Content-Security-Policy': "frame-ancestors 'self' https://youtube.com/",
		},
		proxy: {
			'/socket.io': {
				// Target is the origin only. Including /socket.io here made Vite
				// forward requests to /socket.io/socket.io/..., which 500s.
				target: `http://localhost:${SERVER_PORT}`,
				changeOrigin: true,
				secure: false,
				ws: true,
			},
		},
	},
});
