// Helpers for applying a conversion to the editor and telling the user what happened.
// Must not import from 'obsidian'.

import type { ConvertResult } from './convert';

export interface LineEdit {
	/** Zero-based line number. */
	line: number;
	oldText: string;
	newText: string;
}

/**
 * The lines that differ between two versions of a note, for editing only those lines in the editor.
 * Returns null if the line counts differ, in which case the caller should replace the whole note.
 */
export function lineEdits(before: string, after: string): LineEdit[] | null {
	const oldLines = before.split('\n');
	const newLines = after.split('\n');
	if (oldLines.length !== newLines.length) return null;

	const edits: LineEdit[] = [];
	oldLines.forEach((oldText, line) => {
		const newText = newLines[line] ?? '';
		if (oldText !== newText) edits.push({ line, oldText, newText });
	});
	return edits;
}

function plural(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** Text for the notice shown after a conversion. */
export function describeResult(result: Pick<ConvertResult, 'converted' | 'repaired' | 'missing'>): string {
	const parts: string[] = [];
	if (result.converted > 0) parts.push(`Converted ${plural(result.converted, 'image link')}.`);
	if (result.repaired > 0) parts.push(`Repaired ${plural(result.repaired, 'path')}.`);
	if (result.missing.length > 0) {
		parts.push(
			`Could not find ${plural(result.missing.length, 'file')}, left unchanged: ${result.missing.join(', ')}.`,
		);
	}
	return parts.length > 0 ? parts.join(' ') : 'No image links to convert.';
}
