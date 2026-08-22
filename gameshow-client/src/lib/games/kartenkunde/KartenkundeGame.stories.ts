import type { Meta, StoryObj } from '@storybook/svelte';
import KartenkundeGame from './KartenkundeGame.svelte';

import '$lib/../app.css';

const meta: Meta<KartenkundeGame> = {
    component: KartenkundeGame,
}

export default meta;

type Story = StoryObj<KartenkundeGame>;

export const Default: Story = {
    
}