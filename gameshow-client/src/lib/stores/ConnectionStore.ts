import { writable } from 'svelte/store';

/**
 * True while the socket is down but socket.io is still retrying.
 *
 * Lets the UI say "reconnecting" instead of pretending everything is fine,
 * without tearing the session down - the rejoin token and the server's grace
 * period do the actual recovery.
 */
export const connectionLost = writable(false);
