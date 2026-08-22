import { divIcon, type DivIcon } from 'leaflet';

/**
 * Map markers, built as Leaflet DivIcons.
 *
 * These render outside Svelte and outside Tailwind's pipeline, so they take
 * literal CSS colour values rather than theme tokens. The shared styling lives
 * in app.css under `.gs-marker`.
 */

const PIN_WIDTH = 30;
const PIN_HEIGHT = 40;

function escapeHtml(value: string): string {
	return value.replace(
		/[&<>"']/g,
		(char) =>
			({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char
	);
}

/** Teardrop pin filled with a player's colour. */
function pinSvg(color: string, ringOpacity: number): string {
	return `
		<svg viewBox="0 0 30 40" width="${PIN_WIDTH}" height="${PIN_HEIGHT}" aria-hidden="true">
			<path
				d="M15 39C15 39 28 24.5 28 15A13 13 0 1 0 2 15C2 24.5 15 39 15 39Z"
				fill="${color}"
				stroke="rgba(255,255,255,${ringOpacity})"
				stroke-width="2"
			/>
			<circle cx="15" cy="15" r="5" fill="rgba(0,0,0,0.45)" />
		</svg>`;
}

/**
 * This client's own guess. Drawn brightest and labelled, because it is the one
 * marker the player is actively steering.
 */
export function ownGuessIcon(color: string, label = 'DU'): DivIcon {
	return divIcon({
		className: 'gs-marker gs-marker-own',
		html: `
			<div class="gs-marker-wrap">
				${pinSvg(color, 0.95)}
				<span class="gs-marker-label" style="background:${color}">${escapeHtml(label)}</span>
			</div>`,
		iconSize: [PIN_WIDTH, PIN_HEIGHT],
		iconAnchor: [PIN_WIDTH / 2, PIN_HEIGHT]
	});
}

/**
 * Another player's guess. Only ever placed after the reveal - before that the
 * server does not tell anyone where the opponent pointed.
 */
export function otherGuessIcon(color: string, label: string): DivIcon {
	return divIcon({
		className: 'gs-marker gs-marker-other',
		html: `
			<div class="gs-marker-wrap">
				${pinSvg(color, 0.6)}
				<span class="gs-marker-label" style="background:${color}">${escapeHtml(label)}</span>
			</div>`,
		iconSize: [PIN_WIDTH, PIN_HEIGHT],
		iconAnchor: [PIN_WIDTH / 2, PIN_HEIGHT]
	});
}

/** The real location, revealed at the end of a round. Belongs to no player. */
export function correctAnswerIcon(color: string): DivIcon {
	return divIcon({
		className: 'gs-marker gs-marker-correct',
		html: `
			<div class="gs-marker-wrap">
				<svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
					<circle cx="18" cy="18" r="15" fill="none" stroke="${color}" stroke-width="3" />
					<circle cx="18" cy="18" r="8" fill="none" stroke="${color}" stroke-width="3" />
					<circle cx="18" cy="18" r="2.5" fill="${color}" />
				</svg>
			</div>`,
		iconSize: [36, 36],
		iconAnchor: [18, 18]
	});
}
