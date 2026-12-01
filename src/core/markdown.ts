// Finds links in Markdown text, outside fenced code blocks and inline code. Must not import from 'obsidian'.

/**
 * Group 1: the inside of `![[...]]`.
 * Group 2: the inside of `[[...]]`.
 * Groups 3 to 7 for a Markdown link `[text](dest =300x "title")`: the "!" of an image, the text (which
 * may hold brackets or an image, as in `[![](a.png)](page.md)`), the destination (which may hold raw
 * spaces and balanced brackets), an ADO size and a title.
 */
export const LINK =
	/!\[\[([^\]\n]+?)\]\]|(?<!\\)\[\[([^[\]\n]+?)\]\](?!\()|(!?)(?<!\\)\[((?:!\[[^\]\n]*\]\([^)\n]*\)|\[[^[\]\n]*\]|[^\]\n])*?)\]\(((?:[^()\n]|\([^()\n]*\))*?)(\s+=\d*x\d*)?(\s+"[^"\n]*")?\)/g;

const INLINE_CODE = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;
// A fence may be indented inside a list item or sit in a block quote: shell code such as `[[ -f x ]]`
// in one must not be read as a link.
const FENCE_OPEN = /^(?:[ \t>]|[-*+] |\d{1,9}[.)] )*(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^[ \t>]*(`{3,}|~{3,})\s*$/;
// ADO blocks, such as `::: mermaid`. Mermaid's `A[[Text]]` is a shape, not a link.
const COLON_OPEN = /^\s*:::\s*[a-z]/i;
const COLON_CLOSE = /^\s*:::\s*$/;

/** The parts of a match of {@link LINK}. Exactly one of `embed`, `wiki` and `dest` is set. */
export interface LinkMatch {
	/** The whole match, returned unchanged when the replacer gives null. */
	match: string;
	/** Inside of `![[...]]`, for an embed. */
	embed?: string;
	/** Inside of `[[...]]`, for a page link. */
	wiki?: string;
	/** Whether the link is in the properties (YAML) at the top of the note, where Markdown links do not work. */
	properties: boolean;
	/** "!" for a Markdown image, "" for a plain link. */
	bang: string;
	label: string;
	/** Destination of a Markdown link, exactly as written. */
	dest?: string;
	/** ADO size such as ` =300x`, with its leading space, or "". */
	size: string;
	/** Title such as ` "Title"`, with its leading space, or "". */
	title: string;
}

/** Returns the replacement for a link, or null to leave it as it is. */
export type LinkReplacer = (link: LinkMatch) => string | null;

function replaceInSegment(segment: string, replacer: LinkReplacer, properties: boolean): string {
	return segment.replace(
		LINK,
		(
			match: string,
			embed: string | undefined,
			wiki: string | undefined,
			bang: string | undefined,
			label: string | undefined,
			dest: string | undefined,
			size: string | undefined,
			title: string | undefined,
		) => {
			const text = label ?? '';
			// An image used as the text of a link is a link of its own.
			const inner = text.includes('](') ? replaceInSegment(text, replacer, properties) : text;
			const replaced = replacer({
				match,
				embed,
				wiki,
				properties,
				bang: bang ?? '',
				label: inner,
				dest,
				size: size ?? '',
				title: title ?? '',
			});
			return replaced ?? (inner === text ? match : match.replace(text, () => inner));
		},
	);
}

// Stand in for inline code while links are looked for, so a link whose text holds code is still found
// and links inside code are not. These two code points are never used in text.
const CODE_OPEN = '\uFDD0';
const CODE_MASK = /\uFDD0(\d+)\uFDD1/g;

function replaceInLine(line: string, replacer: LinkReplacer, properties: boolean): string {
	const codes: string[] = [];
	const masked = line.replace(INLINE_CODE, (code: string) => `${CODE_OPEN}${codes.push(code) - 1}\uFDD1`);
	const replaced = replaceInSegment(
		masked,
		(link) => ((link.embed ?? link.wiki ?? link.dest ?? '').includes(CODE_OPEN) ? null : replacer(link)),
		properties,
	);
	return replaced.replace(CODE_MASK, (_, index: string) => codes[Number(index)] ?? '');
}

/** Index in `lines` (text and line breaks in turn) of the line that closes the properties, or -1 if there are none. */
function propertiesEnd(lines: readonly string[]): number {
	if (!/^---\s*$/.test(lines[0] ?? '')) return -1;
	for (let i = 2; i < lines.length; i += 2) if (/^(?:---|\.\.\.)\s*$/.test(lines[i] ?? '')) return i;
	return -1;
}

/** Index of the line that closes the `:::` block opened at `start`, or -1 if nothing closes it. */
function colonEnd(lines: readonly string[], start: number): number {
	for (let i = start + 2; i < lines.length; i += 2) if (COLON_CLOSE.test(lines[i] ?? '')) return i;
	return -1;
}

/** The lines round a line, as they were before any change, and whether it is in the properties. */
export interface LineContext {
	previous: string | undefined;
	next: string | undefined;
	properties: boolean;
}

/**
 * Calls `change` for every line in `text` that is not in a fenced code block or one of ADO's `:::` blocks,
 * and returns the text with the changes made. Null removes the line. Line breaks are kept as they were.
 */
export function replaceLines(text: string, change: (line: string, context: LineContext) => string | null): string {
	// Odd entries are the line breaks, kept as they were.
	const lines = text.split(/(\r?\n)/);
	const original = [...lines];
	const properties = propertiesEnd(lines);
	let fence: { char: string; length: number } | null = null;

	for (let i = 0; i < lines.length; i += 2) {
		const line = lines[i] ?? '';

		if (fence !== null) {
			const close = FENCE_CLOSE.exec(line);
			const marker = close?.[1] ?? '';
			if (marker[0] === fence.char && marker.length >= fence.length) fence = null;
			continue;
		}

		const open = FENCE_OPEN.exec(line);
		const marker = open?.[1] ?? '';
		// A backtick fence cannot have a backtick in its info string: that is inline code.
		if (marker !== '' && !(marker[0] === '`' && (open?.[2] ?? '').includes('`'))) {
			fence = { char: marker.charAt(0), length: marker.length };
			continue;
		}

		if (COLON_OPEN.test(line)) {
			const end = colonEnd(lines, i);
			if (end !== -1) {
				i = end;
				continue;
			}
		}

		const changed = change(line, {
			previous: original[i - 2],
			next: original[i + 2],
			properties: i <= properties,
		});
		lines[i] = changed ?? '';
		if (changed === null && i > 0) lines[i - 1] = '';
	}

	return lines.join('');
}

/**
 * Calls `replacer` for every embed, page link and Markdown link in `text`, skipping fenced code
 * blocks, ADO's `:::` blocks and inline code, and returns the text with the replacements made.
 */
export function replaceLinks(text: string, replacer: LinkReplacer): string {
	return replaceLines(text, (line, { properties }) => replaceInLine(line, replacer, properties));
}

/** Decodes `%20` and the like, leaving the text as it was if it is not valid percent-encoding. */
export function safeDecode(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

/** Whether a link destination is a web, mail or data link, an absolute path, a heading or `<bracketed>`. */
export function isExternalOrSpecial(dest: string): boolean {
	return dest === '' || /^[a-z][a-z0-9+.-]*:/i.test(dest) || /^(\/|#|<)/.test(dest);
}

/** Whether a link destination is nothing in the vault: a web, mail or data link, `//host`, `\\server`, `?query` or a heading. */
export function isOutsideVault(dest: string): boolean {
	return dest === '' || /^[a-z][a-z0-9+.-]*:/i.test(dest) || /^(\/\/|\\\\|\?|#)/.test(dest);
}
