import type { BrowserWindow } from 'electron';

/**
 * Meldet, ob das Spielfenster vorne ist, nie was sonst offen ist. In verdeckten
 * Runden zeigen Bildschirmfreigabe und Screenshots das Fenster nicht.
 */
export function createGuard(window: BrowserWindow, report: (away: boolean) => void) {
	let fullscreen = false;
	window.on('blur', () => report(true));
	window.on('focus', () => report(false));
	window.on('leave-full-screen', () => {
		if (fullscreen) window.setFullScreen(true);
	});

	return (open: boolean, strict: boolean): void => {
		window.setContentProtection(open);
		if (strict !== fullscreen) {
			fullscreen = strict;
			window.setFullScreen(strict);
		}
		if (open) report(!window.isFocused());
	};
}
