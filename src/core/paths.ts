// Path maths for links. Must not import from 'obsidian'.

import { safeDecode } from './markdown';

export interface RelativePathOptions {
	/** Write spaces as %20. Defaults to true. Other link-breaking characters are always encoded. */
	encodeSpaces?: boolean;
}

/** Characters that break a Markdown link destination, or change what the path means. */
const ALWAYS_ENCODED = /[()[\]#?%<>]/g;
const SPACE = / /g;

function percentEncode(char: string): string {
	return '%' + char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0');
}

function encodeSegment(segment: string, encodeSpaces: boolean): string {
	const encoded = segment.replace(ALWAYS_ENCODED, percentEncode);
	return encodeSpaces ? encoded.replace(SPACE, percentEncode) : encoded;
}

/** The `#...` part of a link, kept as written apart from characters that break a Markdown link. */
export function rawAnchor(subpath: string): string {
	return '#' + subpath.replace(/[()[\]#%<> ]/g, percentEncode);
}

/**
 * The `#heading` part of a link to a heading, as ADO writes its ids: the heading's Markdown in lower
 * case, each space a hyphen, the rest percent-encoded (`Q & A` is `#q-%26-a`). Round brackets, which
 * ADO does not encode but accepts encoded, would break a Markdown link. A block reference (`^id`) means
 * nothing to ADO and is kept.
 */
export function adoAnchor(heading: string): string {
	if (heading.startsWith('^')) return rawAnchor(heading);
	const slug = heading.trim().toLowerCase().replace(/\s/g, '-');
	return '#' + encodeURIComponent(slug).replace(/[()]/g, percentEncode);
}

function lettersAndDigits(text: string): string {
	return text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
}

/**
 * The heading of a note that a link means. Obsidian leaves characters such as ":" and "#" out of its
 * links, so a heading with the same letters and digits will do if none is the same. Gives `wanted`
 * back if there is no such heading.
 */
export function findHeading(wanted: string, headings: readonly string[]): string {
	const exact = wanted.trim().toLowerCase();
	const loose = lettersAndDigits(wanted);
	return (
		headings.find((heading) => heading.trim().toLowerCase() === exact) ??
		(loose === '' ? undefined : headings.find((heading) => lettersAndDigits(heading) === loose)) ??
		wanted
	);
}

/**
 * Brings the `#heading` part of a link from Obsidian's form (`#Set%20up`, `#One#Two%20b`) to ADO's. Only
 * a heading with a space is changed: ADO ignores letter case, and its own ids never hold a space. ADO
 * has no nested form, so the last heading is used. `headings` are those of the note linked to.
 */
export function repairAnchor(anchor: string, headings: readonly string[] = []): string {
	const decoded = safeDecode(anchor);
	if (!/\s/.test(decoded)) return anchor;
	const last = decoded.split('#').filter((part) => part.trim() !== '').pop();
	return last === undefined ? anchor : adoAnchor(findHeading(last, headings));
}

/** Whether a vault path is, or is inside, a dot-folder or dot-file, which Obsidian does not index. */
export function isHidden(path: string): boolean {
	return path.split('/').some((part) => part.startsWith('.'));
}

function splitPath(path: string): string[] {
	return path.replace(/\\/g, '/').split('/').filter((part) => part !== '' && part !== '.');
}

/**
 * Vault path that a relative link (`./a.png`, `../img/a.png`) in a note points to.
 * Returns null if the link goes above the vault root. The link must already be decoded.
 */
export function resolveRelative(noteFile: string, link: string): string | null {
	const parts = splitPath(noteFile).slice(0, -1);
	for (const part of link.replace(/\\/g, '/').split('/')) {
		if (part === '' || part === '.') continue;
		if (part === '..') {
			if (parts.length === 0) return null;
			parts.pop();
		} else {
			parts.push(part);
		}
	}
	return parts.join('/');
}

/**
 * Link path from a note to an image, for use in `![](...)`.
 *
 * Both arguments are vault-relative file paths (for example `Guides/Setup.md` and
 * `attachments/a.png`). The result is relative to the note's folder, uses forward slashes
 * and always starts with `./` or `../`.
 */
export function relativePath(
	noteFile: string,
	imageFile: string,
	options: RelativePathOptions = {},
): string {
	const encodeSpaces = options.encodeSpaces ?? true;

	const noteFolders = splitPath(noteFile).slice(0, -1);
	const imageParts = splitPath(imageFile);
	const imageFolders = imageParts.slice(0, -1);

	// Count the folders the note and the image share, from the vault root down.
	let shared = 0;
	while (
		shared < noteFolders.length &&
		shared < imageFolders.length &&
		noteFolders[shared] === imageFolders[shared]
	) {
		shared++;
	}

	const ups = noteFolders.length - shared;
	const prefix = ups === 0 ? './' : '../'.repeat(ups);
	const rest = imageParts.slice(shared).map((part) => encodeSegment(part, encodeSpaces));

	return prefix + rest.join('/');
}
