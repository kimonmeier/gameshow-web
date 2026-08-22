import type { Meta, StoryObj } from '@storybook/svelte';

import '$lib/../app.css';
import MemoryGame from './MemoryGame.svelte';
import type { MemoryIcon } from 'gameshow-lib/games/memory/MemoryIcon';
import type { MemoryCardSlot } from 'gameshow-lib/games/memory/MemoryCardSlot';
import { memoryAnzCol, memoryAnzRows, memorySlots, openCards, revealedIcons } from './stores';

const meta: Meta<MemoryGame> = {
	component: MemoryGame,
	beforeEach: () => {
		const slots: MemoryCardSlot[] = [];
		let label = 1;

		for (let y = 0; y < 2; y++) {
			for (let x = 0; x < 4; x++) {
				slots.push({ position: { x, y }, label: label++ });
			}
		}

		memoryAnzCol.set(4);
		memoryAnzRows.set(2);
		memorySlots.set(slots);

		// One pair face up, to show both card states at once.
		openCards.set([
			{ x: 0, y: 0 },
			{ x: 1, y: 0 }
		]);
		revealedIcons.set({
			'0,0': 'mdi:antenna' as MemoryIcon,
			'1,0': 'mdi:antenna' as MemoryIcon
		});
	}
};

export default meta;

type Story = StoryObj<MemoryGame>;

export const Default: Story = {};
