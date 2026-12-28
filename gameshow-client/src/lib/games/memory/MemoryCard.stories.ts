import MemoryCard from "./MemoryCard.svelte";
import type { Meta, StoryObj } from '@storybook/svelte';

import '$lib/../app.css';

const meta: Meta<MemoryCard> = {
    component: MemoryCard,
}

export default meta;

type Story = StoryObj<MemoryCard>;

export const Default: Story = {
    
}