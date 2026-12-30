import type { ServerGame } from 'gameshow-sdk';
import { list, object, text, value } from 'gameshow-sdk/values';
import {
	createRelay,
	relayFields,
	relayMessages,
	type RelaySaved,
	type RelaySettings,
	type RelayView,
} from '../../shared/relay';
import { parse, type Entry } from '../entries';
import lists from './lists.json';

interface List {
	topic: string;
	/** Ein Eintrag pro Zeile. */
	entries: string;
}
interface Settings extends RelaySettings {
	lists: List[];
}
export interface View extends RelayView {
	topic: string | null;
	/** Was noch niemand genannt hat, ist `null`. */
	entries: (string | null)[];
	/** Was auch gilt, nur für den Gamemaster. */
	also: string[];
}

export default {
	apiVersion: 1,
	teamSizes: [1, 2],
	settings: [
		...relayFields(3, 15),
		{
			key: 'lists',
			label: 'Listen',
			type: 'list',
			min: 1,
			help: 'Ein Eintrag pro Zeile. In Klammern steht, was auch gilt: Niederlande (Holland).',
			default: lists,
			fields: [
				{ key: 'topic', label: 'Thema', type: 'text' },
				{ key: 'entries', label: 'Alle Einträge', type: 'text', long: true },
			],
		},
	],
	check: ({ lists }) =>
		lists.flatMap(({ topic, entries }) => {
			const { length } = parse(entries);
			return length < 2 || length > 24 ? [`«${topic}» braucht 2 bis 24 Einträge.`] : [];
		}),
	practice: { lists: [{ topic: 'Himmelsrichtungen', entries: 'Norden\nOsten\nSüden\nWesten' }] },
	messages: relayMessages,

	create(ctx, settings, saved?: RelaySaved) {
		let topic = '';
		let entries: Entry[] = [];

		const relay = createRelay(
			ctx,
			settings,
			{
				begin() {
					const drawn = ctx.draw<List>('lists');
					if (!drawn) return false;
					topic = drawn.topic;
					entries = parse(drawn.entries);
					return true;
				},
				size: () => entries.length,
				left: () => ctx.remaining('lists'),
			},
			saved,
		);

		return {
			onMessage: relay.onMessage,
			repeat: relay.repeat,
			view: ({ role }): View => {
				const master = role === 'gamemaster';
				return {
					...relay.view(),
					topic: topic || null,
					entries: entries.map(({ name }, at) => (master || relay.seen(at) ? name : null)),
					also: master ? entries.map(({ also }) => also) : [],
				};
			},
			save: relay.save,
			values: () => ({
				...relay.values(),
				topic: value(
					'Thema',
					text,
					() => topic,
					(next) => (topic = next),
				),
				entries: value(
					'Einträge',
					list(object({ name: ['Eintrag', text], also: ['Gilt auch', text] })),
					() => entries,
					(next: Entry[]) => {
						if (next.length !== entries.length) throw new Error('Die Anzahl Einträge steht fest.');
						entries = next;
					},
				),
			}),
		};
	},
} satisfies ServerGame<Settings>;
