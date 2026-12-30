import type { ServerGame } from 'gameshow-sdk';
import { text, value } from 'gameshow-sdk/values';
import {
	createRelay,
	relayFields,
	relayMessages,
	type RelaySaved,
	type RelaySettings,
	type RelayView,
} from '../../shared/relay';
import topics from './topics.json';

interface Topic {
	topic: string;
	/** Buchstaben, die nicht zählen. */
	blocked: string;
}
interface Settings extends RelaySettings {
	topics: Topic[];
}
export interface View extends RelayView {
	topic: string | null;
	blocked: string;
}

export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const clean = (letters: string) => letters.toUpperCase().replace(/[^A-Z]/g, '');

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...relayFields(4, 10),
		{
			key: 'topics',
			label: 'Themen',
			type: 'list',
			min: 1,
			default: topics,
			fields: [
				{ key: 'topic', label: 'Thema', type: 'text' },
				{
					key: 'blocked',
					label: 'Gesperrte Buchstaben',
					type: 'text',
					optional: true,
					placeholder: 'QXY',
				},
			],
		},
	],
	check: ({ topics }) =>
		topics.flatMap(({ topic, blocked }) =>
			new Set(clean(blocked)).size > LETTERS.length - 2
				? [`«${topic}» braucht mindestens zwei freie Buchstaben.`]
				: [],
		),
	practice: { topics: [{ topic: 'Früchte und Gemüse', blocked: 'JUXY' }] },
	messages: relayMessages,

	create(ctx, settings, saved?: RelaySaved) {
		let topic = '';
		let blocked = '';

		const relay = createRelay(
			ctx,
			settings,
			{
				begin() {
					const drawn = ctx.draw<Topic>('topics');
					if (!drawn) return false;
					topic = drawn.topic;
					blocked = clean(drawn.blocked);
					return true;
				},
				size: () => LETTERS.length,
				allowed: (at) => !blocked.includes(LETTERS[at]),
				left: () => ctx.remaining('topics'),
			},
			saved,
		);

		return {
			onMessage(type, payload) {
				// Zu den übrigen Buchstaben gibt es nichts aufzudecken.
				if (type === 'OPEN' || (type === 'TAKE' && relay.view().step !== 'turn')) return;
				relay.onMessage(type, payload);
			},
			repeat: relay.repeat,
			view: (): View => ({ ...relay.view(), topic: topic || null, blocked }),
			save: relay.save,
			values: () => ({
				...relay.values(),
				topic: value(
					'Thema',
					text,
					() => topic,
					(next) => (topic = next),
				),
				blocked: value(
					'Gesperrte Buchstaben',
					text,
					() => blocked,
					(next: string) => (blocked = clean(next)),
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
