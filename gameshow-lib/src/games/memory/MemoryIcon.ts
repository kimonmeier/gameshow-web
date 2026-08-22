import type { Opaque } from '../../OpaqueTypes';

/** An Iconify icon name used on a memory card, e.g. "mdi:cat". */
export type MemoryIcon = Opaque<string, 'MemoryIcon'>;

export function asMemoryIcon(value: string): MemoryIcon {
	return value as MemoryIcon;
}
