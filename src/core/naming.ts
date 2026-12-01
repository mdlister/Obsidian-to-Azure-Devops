// File names for pasted images. Must not import from 'obsidian'.

const FALLBACK_NAME = 'image';
const FALLBACK_EXTENSION = 'png';

// Characters that break a link or are not allowed in an ADO wiki file name, plus control characters.
// eslint-disable-next-line no-control-regex -- removing control characters is the point
const DISLIKED = /[\\/:*?"<>|#%[\]()\u0000-\u001f]/g;

/** Makes text safe for a file name: removes disliked characters and turns spaces into hyphens. */
function clean(text: string): string {
	return text
		.replace(DISLIKED, '')
		.replace(/\s+/g, '-')
		.replace(/-{2,}/g, '-')
		.replace(/^[-.]+|[-.]+$/g, '');
}

function cleanExtension(extension: string): string {
	return extension.trim().replace(/^\.+/, '').toLowerCase().replace(/[^a-z0-9]/g, '') || FALLBACK_EXTENSION;
}

/**
 * Builds the name for a pasted image, for example `Setup-1.png`.
 *
 * - `pattern` may use `{note}` (the note name) and `{n}` (a number that goes up until the name is free).
 * - `existing` is the list of file names already in the attachments folder. Case is ignored.
 * - Without `{n}` in the pattern, the plain name is used if it is free, otherwise `-2`, `-3` and so on.
 */
export function nextFileName(
	pattern: string,
	noteName: string,
	existing: readonly string[],
	extension: string = FALLBACK_EXTENSION,
): string {
	const ext = cleanExtension(extension);
	const taken = new Set(existing.map((name) => name.toLowerCase()));
	const note = clean(noteName) || FALLBACK_NAME;
	const hasNumber = /\{n\}/.test(pattern);

	// One pass, so a note name that happens to contain "{n}" is not replaced.
	const build = (n: number): string =>
		clean(pattern.replace(/\{(note|n)\}/g, (_match, key: string) => (key === 'note' ? note : String(n)))) ||
		FALLBACK_NAME;

	const isFree = (name: string): boolean => !taken.has(`${name}.${ext}`.toLowerCase());

	if (hasNumber) {
		for (let n = 1; ; n++) {
			const name = build(n);
			if (isFree(name)) return `${name}.${ext}`;
		}
	}

	const plain = build(1);
	if (isFree(plain)) return `${plain}.${ext}`;
	for (let n = 2; ; n++) {
		const name = `${plain}-${n}`;
		if (isFree(name)) return `${name}.${ext}`;
	}
}

/**
 * Name for a dropped file that is not an image, keeping its own name, for example `notes.txt`.
 * If the name is taken (case is ignored) `-2`, `-3` and so on are added before the extension.
 */
export function uniqueFileName(fileName: string, existing: readonly string[]): string {
	const dot = fileName.lastIndexOf('.');
	const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
	const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
	const suffix = ext === '' ? '' : `.${ext}`;
	const taken = new Set(existing.map((name) => name.toLowerCase()));
	const base = clean(stem) || 'file';

	if (!taken.has(`${base}${suffix}`.toLowerCase())) return `${base}${suffix}`;
	for (let n = 2; ; n++) {
		const name = `${base}-${n}${suffix}`;
		if (!taken.has(name.toLowerCase())) return name;
	}
}
