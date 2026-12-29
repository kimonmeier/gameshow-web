<script lang="ts">
	import { TRAITS, type Card } from '../cards';

	/** Die Zeichen einer Karte, auch bei wenig Farbsehen gut zu unterscheiden. */
	let { card }: { card: Card } = $props();
	const id = $props.id();

	const COLORS = ['#d3214a', '#1f63e0', '#f08a00'];
	const SHAPES = [
		'M16 1 32 32 16 63 0 32Z',
		'M16 1a14 14 0 0 1 14 14v34a14 14 0 0 1-28 0V15A14 14 0 0 1 16 1Z',
		'M6 5C17-3 33 5 28 24c-2 10 5 18 3 28-3 14-20 14-26 5-6-9 5-18 3-29C6 20-2 12 6 5Z',
	];
	const color = $derived(COLORS[card.color]);
	const fill = $derived([color, `url(#${id})`, 'none'][card.fill]);
	const label = $derived(TRAITS.map(({ key, options }) => options[card[key]]).join(', '));
</script>

<svg viewBox="0 0 150 100" role="img" aria-label={label}>
	<pattern {id} width="6" height="6" patternUnits="userSpaceOnUse">
		<path d="M0 3h6" stroke={color} stroke-width="2.4" />
	</pattern>
	<!-- Leicht nach rechts gerückt, links oben steht die Nummer. -->
	{#each { length: card.count + 1 }, at}
		<path
			transform="translate({83 + (at - card.count / 2) * 40} 34) translate(-16 -16)"
			d={SHAPES[card.shape]}
			{fill}
			stroke={color}
			stroke-width="3.6"
			stroke-linejoin="round"
		/>
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
