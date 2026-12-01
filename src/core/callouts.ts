// Converts Obsidian callouts to blockquotes that Azure DevOps can show, and back again.
// Must not import from 'obsidian'.

import { replaceLines } from './markdown';

/** Icon for each type of callout Obsidian knows, its other names included. */
const ICONS: Readonly<Record<string, string>> = {
	note: '📝',
	abstract: '📋',
	summary: '📋',
	tldr: '📋',
	info: 'ℹ️',
	todo: '☑️',
	tip: '💡',
	hint: '💡',
	important: '❗',
	success: '✅',
	check: '✅',
	done: '✅',
	question: '❓',
	help: '❓',
	faq: '❓',
	warning: '⚠️',
	caution: '⚠️',
	attention: '⚠️',
	failure: '❌',
	fail: '❌',
	missing: '❌',
	danger: '⛔',
	error: '⛔',
	bug: '🐞',
	example: '🧪',
	quote: '💬',
	cite: '💬',
};
const OTHER_ICON = '📝';

/** Emoji are sometimes written without the mark that asks for the colour form. */
function plainIcon(icon: string): string {
	return icon.replace(/️/g, '');
}

const KNOWN_ICONS = new Set(Object.values(ICONS).map(plainIcon));

// The start of a line in a blockquote: indents, list markers and at least one ">".
const PREFIX = '^((?:[ \\t]|[-*+][ \\t]|\\d{1,9}[.)][ \\t])*>(?:[ \\t]|>|[-*+][ \\t]|\\d{1,9}[.)][ \\t])*)';
// `[!type]`, a fold marker and a title. Anything after "|" in the brackets is for Obsidian themes.
const CALLOUT = new RegExp(PREFIX + '\\[!([^\\]|:*]+)(?:\\|[^\\]]*)?\\][+-]?[ \\t]*(.*)$', 'u');
// `**icon Label**`, `**icon Label: title**` or `**icon Label:** title`.
const CONVERTED = new RegExp(PREFIX + '\\*\\*(\\S+) ([^:*]+?)(?:\\*\\*|: ([^*]+)\\*\\*|:\\*\\* (.+?))[ \\t]*$', 'u');
const QUOTE_START = /^(?:[ \t]|[-*+][ \t]|\d{1,9}[.)][ \t]|>)*/;
const LIST_MARKER = /[-*+]|\d{1,9}[.)]/;

function quoteDepth(line: string | undefined): number {
	return (QUOTE_START.exec(line ?? '')?.[0] ?? '').split('>').length - 1;
}

/** Obsidian only makes a callout of the first line of a blockquote. */
function startsQuote(prefix: string, line: string, previous: string | undefined): boolean {
	return LIST_MARKER.test(prefix) || quoteDepth(previous) < quoteDepth(line);
}

/** Whether a line is in a blockquote at least this deep. */
function inQuote(line: string | undefined, depth: number): line is string {
	return line !== undefined && quoteDepth(line) >= depth;
}

function isBlankQuote(line: string): boolean {
	return /^[ \t>]*$/.test(line);
}

function labelFor(type: string): string {
	if (type === 'faq' || type === 'tldr') return type.toUpperCase();
	return type.charAt(0).toUpperCase() + type.slice(1);
}

export interface CalloutResult {
	text: string;
	/** The first line of each callout that was converted, as it was, without the ">". */
	callouts: string[];
}

/**
 * Turns `> [!note] Title` into `> **📝 Note: Title**`, with an empty line after it so that Azure DevOps
 * starts the message on a line of its own. The message is kept. Fold markers are dropped. Code,
 * properties and quotes that are not callouts are left alone.
 */
export function calloutsToAdo(text: string): CalloutResult {
	const callouts: string[] = [];
	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const out = replaceLines(text, (line, { previous, next, properties }) => {
		const match = properties ? null : CALLOUT.exec(line);
		if (!match) return line;
		const prefix = match[1] ?? '';
		const type = (match[2] ?? '').trim().toLowerCase();
		const title = (match[3] ?? '').trim();
		if (type === '' || !startsQuote(prefix, line, previous)) return line;

		callouts.push(line.slice(prefix.length).trim());
		const start = `${ICONS[type] ?? OTHER_ICON} ${labelFor(type)}`;
		let heading = `**${start}**`;
		// A title with bold or italics of its own stays outside the bold.
		if (title !== '') heading = title.includes('*') ? `**${start}:** ${title}` : `**${start}: ${title}**`;

		const message = inQuote(next, quoteDepth(line)) && !isBlankQuote(next);
		const blank = prefix.replace(/[^\s>]/g, ' ').trimEnd();
		return prefix + heading + (message ? eol + blank : '');
	});
	return { text: out, callouts };
}

/**
 * Turns blockquotes written by {@link calloutsToAdo} back into callouts. Other quotes are left alone: the
 * first line has to hold the icon and name of a type.
 */
export function calloutsToObsidian(text: string): CalloutResult {
	const callouts: string[] = [];
	let dropBlank = false;
	const out = replaceLines(text, (line, { previous, next, properties }) => {
		if (dropBlank) {
			dropBlank = false;
			return null;
		}
		const match = properties ? null : CONVERTED.exec(line);
		if (!match) return line;
		const prefix = match[1] ?? '';
		const icon = plainIcon(match[2] ?? '');
		const type = (match[3] ?? '').trim().toLowerCase();
		const title = (match[4] ?? match[5] ?? '').trim();
		if (!KNOWN_ICONS.has(icon) || icon !== plainIcon(ICONS[type] ?? OTHER_ICON)) return line;
		if (!startsQuote(prefix, line, previous)) return line;

		callouts.push(line.slice(prefix.length).trim());
		dropBlank = inQuote(next, quoteDepth(line)) && isBlankQuote(next);
		return `${prefix}[!${type}]${title === '' ? '' : ' ' + title}`;
	});
	return { text: out, callouts };
}
