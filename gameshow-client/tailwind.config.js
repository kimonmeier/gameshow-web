import daisyui from 'daisyui';
import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{html,js,svelte,ts}'],
	theme: {
		extend: {
			fontFamily: {
				// Display face for the broadcast surfaces - big, characterful.
				display: ['Gameshow', 'Impact', 'sans-serif'],
				// Everything the gamemaster reads at speed uses a clean UI face.
				sans: [
					'Inter',
					'ui-sans-serif',
					'system-ui',
					'-apple-system',
					'Segoe UI',
					'Roboto',
					'Helvetica Neue',
					'Arial',
					'sans-serif'
				],
				mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace']
			},
			boxShadow: {
				glow: '0 0 40px -8px oklch(var(--p) / 0.65)',
				'glow-lg': '0 0 80px -12px oklch(var(--p) / 0.75)',
				buzz: '0 0 60px 12px oklch(var(--er) / 0.55)'
			},
			backgroundImage: {
				'stage-mesh':
					'radial-gradient(at 10% 0%, oklch(var(--p) / 0.13) 0px, transparent 45%), radial-gradient(at 92% 6%, oklch(var(--s) / 0.10) 0px, transparent 40%), radial-gradient(at 78% 96%, oklch(var(--a) / 0.07) 0px, transparent 42%)'
			},
			keyframes: {
				'buzz-pulse': {
					'0%, 100%': { boxShadow: '0 0 40px 6px oklch(var(--er) / 0.35)' },
					'50%': { boxShadow: '0 0 70px 18px oklch(var(--er) / 0.75)' }
				},
				'rise-in': {
					'0%': { opacity: '0', transform: 'translateY(1.25rem) scale(0.97)' },
					'100%': { opacity: '1', transform: 'translateY(0) scale(1)' }
				},
				'title-in': {
					'0%': { opacity: '0', transform: 'scale(1.6)', filter: 'blur(12px)' },
					'55%': { opacity: '1', transform: 'scale(1)', filter: 'blur(0)' },
					'100%': { opacity: '1', transform: 'scale(1)', filter: 'blur(0)' }
				},
				'fade-in': {
					'0%': { opacity: '0' },
					'100%': { opacity: '1' }
				},
				shimmer: {
					'0%': { backgroundPosition: '-200% 0' },
					'100%': { backgroundPosition: '200% 0' }
				},
				'flip-in': {
					'0%': { transform: 'rotateY(0deg)' },
					'100%': { transform: 'rotateY(180deg)' }
				}
			},
			animation: {
				'buzz-pulse': 'buzz-pulse 1.6s ease-in-out infinite',
				'rise-in': 'rise-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both',
				// Opacity only: safe on layout-critical containers, because a
				// transform that never finishes would leave them mis-sized.
				'fade-in': 'fade-in 0.35s ease-out both',
				'title-in': 'title-in 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
				shimmer: 'shimmer 2.5s linear infinite'
			}
		}
	},
	plugins: [typography, daisyui],
	daisyui: {
		themes: [
			{
				gameshow: {
					// Violet/fuchsia keeps the show's existing identity, but on a
					// near-black stage so the cams and game boards carry the colour.
					primary: '#a855f7',
					'primary-content': '#faf5ff',
					secondary: '#ec4899',
					'secondary-content': '#fdf2f8',
					accent: '#22d3ee',
					'accent-content': '#042f2e',
					neutral: '#1c1a29',
					'neutral-content': '#d8d4e8',
					'base-100': '#0f0d17',
					'base-200': '#171426',
					'base-300': '#221d38',
					'base-content': '#ece9f7',
					info: '#38bdf8',
					'info-content': '#082f49',
					success: '#34d399',
					'success-content': '#022c22',
					warning: '#fbbf24',
					'warning-content': '#451a03',
					error: '#fb7185',
					'error-content': '#4c0519',
					'--rounded-box': '1.25rem',
					'--rounded-btn': '0.75rem',
					'--rounded-badge': '2rem',
					'--animation-btn': '0.2s',
					'--animation-input': '0.2s',
					'--btn-focus-scale': '0.97',
					'--border-btn': '1px',
					'--tab-radius': '0.75rem'
				}
			}
		],
		darkTheme: 'gameshow',
		logs: false
	},
	safelist: [
		'grid-cols-1',
		'grid-cols-2',
		'grid-cols-3',
		'grid-cols-4',
		'grid-cols-5',
		'grid-cols-6',
		'grid-cols-7',
		'grid-cols-8',
		'grid-rows-1',
		'grid-rows-2',
		'grid-rows-3',
		'grid-rows-4',
		'grid-rows-5',
		'grid-rows-6',
		'grid-rows-7',
		'grid-rows-8'
	]
};
