import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(path, 'utf8');

/**
 * Öffentliche Schlüssel, denen Server und App vertrauen. Beim Entwickeln kommt der
 * Schlüssel dieses Rechners dazu, in einer Veröffentlichung (RELEASE=1) nie.
 */
export function trustedKeys() {
	const keys = JSON.parse(read(new URL('./trusted-keys.json', import.meta.url)));
	const dev = `${root}.keys/dev.pub`;

	if (process.env.RELEASE === '1') {
		if (keys.length === 0) {
			throw new Error('Es gibt noch keinen Schlüssel für Veröffentlichungen: yarn gsgame keygen');
		}
	} else if (existsSync(dev)) keys.push(read(dev).trim());

	return keys;
}
