// Pure conversion logic. Must not import from 'obsidian' so it can be unit tested with Vitest.

/** Normalises Windows-style separators to forward slashes. Placeholder until the converter lands. */
export function toForwardSlashes(path: string): string {
	return path.replace(/\\/g, '/');
}
