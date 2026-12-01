// Converts Obsidian image embeds and page links, and repairs Markdown links, to note-relative links.
// Must not import from 'obsidian'. The Obsidian layer supplies the resolver.

import { isExternalOrSpecial, isOutsideVault, replaceLinks, safeDecode } from './markdown';
import { adoAnchor, findHeading, isHidden, rawAnchor, relativePath, repairAnchor, resolveRelative } from './paths';
import { DEFAULT_SETTINGS, type ImageSizeStyle } from './settings';

/** Finds a file from the text of a link. Returns its vault path, or null if there is no such file. */
export type Resolver = (linkpath: string) => string | null;

export interface ConvertOptions {
	/** Vault-relative path of the note being converted, for example `Guides/Setup.md`. */
	notePath: string;
	encodeSpaces?: boolean;
	repairPaths?: boolean;
	imageSizeStyle?: ImageSizeStyle;
	/**
	 * Every file and folder in the vault. When given, page links are converted and repaired as well as
	 * image links, and links ADO cannot follow are reported in `broken`. Used by Prepare.
	 */
	vault?: VaultIndex;
	/**
	 * Where a file was before Prepare renamed it, or undefined if it was not renamed. Obsidian updates
	 * `[[My note]]` to `[[My-note]]` after a rename; the link still reads "My note".
	 */
	renamedFrom?: (path: string) => string | undefined;
	/** The headings of the note at a vault path, as written in Markdown without the leading #s. */
	headingsOf?: (path: string) => readonly string[];
}

/** Looks up vault paths, whatever their letter case, and gives them back as they are on disk. */
export interface VaultIndex {
	findFile(path: string): string | null;
	isFolder(path: string): boolean;
}

/** Builds a {@link VaultIndex}. An exact match wins over one that differs only in letter case. */
export function createVaultIndex(files: readonly string[], folders: readonly string[]): VaultIndex {
	const exact = new Set(files);
	const byLower = new Map(files.map((path) => [path.toLowerCase(), path]));
	const lowerFolders = new Set(folders.map((path) => path.toLowerCase()));
	return {
		findFile: (path) => (exact.has(path) ? path : (byLower.get(path.toLowerCase()) ?? null)),
		isFolder: (path) => path === '' || lowerFolders.has(path.toLowerCase()),
	};
}

/**
 * Why ADO cannot follow a link. `missing`: nothing there. `folder`: ADO has no page for a folder link.
 * `above-root`: a relative path that climbs out of the vault. `path`: the file exists but not at that
 * path, and "Repair paths" is off.
 */
export type BrokenReason = 'missing' | 'folder' | 'above-root' | 'path';

export interface BrokenLink {
	/** The link as written, for example `(Products/)` or `[[Gone]]`. */
	link: string;
	reason: BrokenReason;
	/** Set when the link points into a dot-folder, which only the Obsidian layer can look in: the vault path. */
	hiddenPath?: string;
}

export interface ConvertResult {
	text: string;
	/** Embeds, and page links when `vault` is given, turned into standard Markdown links. */
	converted: number;
	/** Markdown links to attachments (and pages, when `vault` is given) whose path was fixed or brought in line with the settings. */
	repaired: number;
	/** Embeds of files that could not be found. They are left as they were. */
	missing: string[];
	/** Links ADO cannot follow, apart from `missing`. Always empty unless `vault` is given. */
	broken: BrokenLink[];
	/** The embeds and links of images and other files that changed, as they were. */
	images: string[];
	/** The links to pages and headings that changed, as they were. */
	links: string[];
}

// Image formats Obsidian can display.
const IMAGE_EXTENSIONS = new Set(['avif', 'bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp']);
// Things Obsidian embeds that are not attachments. Left alone.
const NOTE_EXTENSIONS = new Set(['md', 'canvas', 'base']);

// ADO's own tags, which look like page links.
const ADO_TAG = /^_(?:TOC|TOSP)_$/;

const SIZE = /^\d+(?:x\d+)?$/;
const PLAUSIBLE_EXTENSION = /^[a-z0-9]{1,5}$/;

function extensionOf(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

function baseName(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

/** The words of a link for a list. Inline code in them is masked by `replaceLinks`, so it shows as "code". */
function shownLabel(label: string): string {
	return label.replace(/\uFDD0\d+\uFDD1/g, 'code');
}

function withoutLeadingDot(path: string): string {
	return path.replace(/^\.\//, '');
}

function imageLink(alt: string, size: string, rel: string, style: ImageSizeStyle, bar: string): string {
	if (style === 'ado') {
		const adoSize = size === '' ? '' : ` =${size.includes('x') ? size : size + 'x'}`;
		return `![${alt}](${rel}${adoSize})`;
	}
	return `![${alt}${size === '' ? '' : bar + size}](${rel})`;
}

/**
 * Converts `![[image.png]]` embeds to `![](./path/image.png)` and, when `repairPaths` is on,
 * adds the folder to Markdown image links that have none. With `vault`, does the same for page links:
 * `[[Note]]` becomes `[Note](./path/Note.md)`. Code blocks and inline code are left alone.
 */
export function convertEmbeds(text: string, resolver: Resolver, options: ConvertOptions): ConvertResult {
	const { notePath } = options;
	const encodeSpaces = options.encodeSpaces ?? DEFAULT_SETTINGS.encodeSpaces;
	const repairPaths = options.repairPaths ?? DEFAULT_SETTINGS.repairPaths;
	const sizeStyle = options.imageSizeStyle ?? DEFAULT_SETTINGS.imageSizeStyle;

	let converted = 0;
	let repaired = 0;
	const missing = new Set<string>();
	const vault = options.vault;
	const broken: BrokenLink[] = [];
	const images: string[] = [];
	const links: string[] = [];
	const headingsOf = (path: string): readonly string[] => options.headingsOf?.(path) ?? [];

	function convertEmbed(inner: string): string | null {
		// In a table the bar is written `\|`, and has to stay that way.
		const bar = inner.includes('\\|') ? '\\|' : '|';
		const parts = inner.split(/\\?\|/).map((part) => part.trim());
		const target = parts[0] ?? '';
		// Headings and blocks (note#Heading) can only be notes.
		if (target === '' || target.includes('#')) {
			const page = target.replace(/#.*$/, '');
			if (vault && page !== '' && resolver(page) === null) broken.push({ link: `![[${inner}]]`, reason: 'missing' });
			return null;
		}

		const resolved = resolver(target);
		if (resolved === null) {
			const ext = extensionOf(target);
			if (IMAGE_EXTENSIONS.has(ext) || (PLAUSIBLE_EXTENSION.test(ext) && !NOTE_EXTENSIONS.has(ext))) {
				missing.add(target);
			} else if (vault) {
				broken.push({ link: `![[${inner}]]`, reason: 'missing' });
			}
			return null;
		}

		const ext = extensionOf(resolved);
		if (ext === '' || NOTE_EXTENSIONS.has(ext)) return null;

		let alt = '';
		let size = '';
		for (const part of parts.slice(1)) {
			if (SIZE.test(part)) {
				if (size === '') size = part;
			} else if (alt === '') {
				alt = part;
			}
		}

		const rel = relativePath(notePath, resolved, { encodeSpaces });
		converted++;
		images.push(`![[${inner}]]`);
		if (!IMAGE_EXTENSIONS.has(ext)) {
			return `[${alt === '' ? baseName(target) : alt}](${rel})`;
		}
		return imageLink(alt, size, rel, sizeStyle, bar);
	}

	/**
	 * Finds the file a link from the wiki root (`/attachments/shot.png`) points to: as a vault path
	 * first, then, for ADO's own `/.attachments/` folder (which Obsidian does not index), by file name.
	 */
	function resolveFromRoot(decoded: string): string | null {
		const path = decoded.replace(/^\/+/, '');
		if (path === '') return null;
		const resolved = resolver(path);
		if (resolved !== null) return resolved;
		return /^\.attachments\//i.test(path) ? resolver(baseName(path)) : null;
	}

	function resolveLink(dest: string): string | null {
		// A link from the wiki root, as ADO writes it. `//host/...` is a web link, so not this.
		if (/^\/(?!\/)/.test(dest)) return resolveFromRoot(safeDecode(dest));
		// Empty, web, mail and data links, headings and <bracketed> destinations.
		if (isExternalOrSpecial(dest)) return null;

		const decoded = safeDecode(dest);
		const target = /^\.{1,2}[/\\]/.test(decoded) ? resolveRelative(notePath, decoded) : decoded;
		return target === null ? null : resolver(target);
	}

	function repairLink(bang: string, label: string, rawDest: string, size: string, title: string): string | null {
		if (!repairPaths) return null;
		const dest = rawDest.trim();
		const resolved = resolveLink(dest);
		if (resolved === null) return null;
		// Links to notes are page links, which are out of scope.
		const ext = extensionOf(resolved);
		if (ext === '' || NOTE_EXTENSIONS.has(ext)) return null;

		const rel = relativePath(notePath, resolved, { encodeSpaces });
		// Already what the settings would write, so leave it. A missing leading ./ alone is not a reason to rewrite.
		if (withoutLeadingDot(rel) === withoutLeadingDot(dest)) return null;

		repaired++;
		images.push(`${bang}[${shownLabel(label)}](${dest})`);
		return `${bang}[${label}](${rel}${size}${title})`;
	}

	/** Converts `[[Note]]`, `[[Note|alias]]` and `[[Note#Heading]]`. */
	function convertPageLink(inner: string, index: VaultIndex): string | null {
		if (ADO_TAG.test(inner.trim())) return null;
		// In a table the bar is written `\|`.
		const bar = /\\?\|/.exec(inner);
		const written = (bar ? inner.slice(0, bar.index) : inner).trim();
		const alias = bar ? inner.slice(bar.index + bar[0].length).trim() : '';
		const hash = written.indexOf('#');
		const target = hash === -1 ? written : written.slice(0, hash).trim();
		const subpath = hash === -1 ? '' : written.slice(hash);
		const headings = subpath.split('#').map((part) => part.trim()).filter((part) => part !== '');
		if (target === '' && headings.length === 0) return null;

		let rel = '';
		let linked = notePath;
		let name = baseName(target);
		if (target !== '') {
			const resolved = target.endsWith('/') ? null : resolver(target);
			if (resolved === null) {
				const folder = target.replace(/^\.?\/+|\/+$/g, '');
				broken.push({ link: `[[${inner}]]`, reason: index.isFolder(folder) ? 'folder' : 'missing' });
				return null;
			}
			linked = resolved;
			rel = relativePath(notePath, resolved, { encodeSpaces });
			name = baseName(options.renamedFrom?.(resolved) ?? target);
		}

		// The text Obsidian shows for the link.
		const shown = [...(target === '' ? [] : [name.replace(/\.md$/i, '')]), ...headings];
		const label = (alias === '' ? shown.join(' > ') : alias).replace(/[[\]]/g, '\\$&');
		const heading = headings[headings.length - 1];
		let anchor = '';
		if (heading !== undefined) {
			const isPage = extensionOf(linked) === 'md';
			// Anything else, such as `doc.pdf#page=2`, has no headings.
			anchor = isPage ? adoAnchor(findHeading(heading, headingsOf(linked))) : rawAnchor(heading);
		}
		converted++;
		links.push(`[[${inner}]]`);
		return `[${label}](${rel}${anchor})`;
	}

	/** Repairs or reports a Markdown link to a page, image or other file. */
	function checkLink(
		bang: string,
		label: string,
		rawDest: string,
		size: string,
		title: string,
		index: VaultIndex,
	): string | null {
		const written = rawDest.trim();
		const dest = /^<.*>$/.test(written) ? written.slice(1, -1).trim() : written;
		if (dest.startsWith('#')) {
			const fixed = repairAnchor(dest, headingsOf(notePath));
			if (!repairPaths || fixed === dest) return null;
			repaired++;
			links.push(`[${shownLabel(label)}](${written})`);
			return `${bang}[${label}](${fixed}${size}${title})`;
		}
		if (isOutsideVault(dest)) return null;

		const hash = dest.indexOf('#');
		const pathPart = hash === -1 ? dest : dest.slice(0, hash);
		const anchor = hash === -1 ? '' : dest.slice(hash);
		const decoded = safeDecode(pathPart).replace(/\\/g, '/');
		const fromRoot = decoded.startsWith('/');
		const dotted = /^\.{1,2}(?:\/|$)/.test(decoded);
		const report = (reason: BrokenReason, hiddenPath?: string): null => {
			broken.push({ link: `${bang}(${written})`, reason, ...(hiddenPath === undefined ? {} : { hiddenPath }) });
			return null;
		};

		// Where ADO looks: from the note's folder, or from the wiki root.
		const adoPath = resolveRelative(fromRoot ? '' : notePath, decoded);
		if (adoPath === null) return report('above-root');

		let found: string | null = null;
		if (!decoded.endsWith('/') && adoPath !== '') {
			found = index.findFile(adoPath) ?? index.findFile(`${adoPath}.md`);
			if (found === null && fromRoot) found = resolveFromRoot(decoded);
			else if (found === null && !dotted) found = resolver(decoded);
			else if (found === null) {
				// An explicit ./ path to a page that is not there is not guessed at; an image is found by name.
				const elsewhere = resolver(adoPath);
				if (elsewhere !== null && !NOTE_EXTENSIONS.has(extensionOf(elsewhere))) found = elsewhere;
			}
		}
		if (found === null) {
			const asFolder = decoded.replace(/^\/+|\/+$/g, '');
			const isFolder = index.isFolder(adoPath) || (!dotted && index.isFolder(asFolder));
			if (isFolder) return report('folder');
			return report('missing', isHidden(adoPath) ? adoPath : undefined);
		}

		const isPage = extensionOf(found) === 'md';
		const newAnchor = isPage ? repairAnchor(anchor, headingsOf(found)) : anchor;
		const rel = relativePath(notePath, found, { encodeSpaces }) + newAnchor;
		const works = adoPath === found && !pathPart.includes('\\');
		if (NOTE_EXTENSIONS.has(extensionOf(found))) {
			// A link that works in both is never rewritten just to look different.
			if (works && newAnchor === anchor && !fromRoot && !(encodeSpaces && /\s/.test(pathPart))) return null;
		} else if (withoutLeadingDot(rel) === withoutLeadingDot(dest)) {
			return null;
		}
		if (!repairPaths) return works ? null : report('path');

		repaired++;
		(NOTE_EXTENSIONS.has(extensionOf(found)) ? links : images).push(`${bang}[${shownLabel(label)}](${written})`);
		return `${bang}[${label}](${rel}${size}${title})`;
	}

	const out = replaceLinks(text, (link) => {
		if (link.embed !== undefined) return convertEmbed(link.embed);
		if (vault === undefined) {
			return link.dest === undefined
				? null
				: repairLink(link.bang, link.label, link.dest, link.size, link.title);
		}
		// Obsidian only follows [[links]] in properties, and ADO shows properties as plain text.
		if (link.properties) return null;
		if (link.wiki !== undefined) return convertPageLink(link.wiki, vault);
		return checkLink(link.bang, link.label, link.dest ?? '', link.size, link.title, vault);
	});

	return { text: out, converted, repaired, missing: [...missing], broken, images, links };
}
