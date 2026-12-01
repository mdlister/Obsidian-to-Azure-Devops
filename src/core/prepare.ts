// Plans "Prepare page for ADO": ADO-safe page names, the renames, .order updates and link fixes.
// Must not import from 'obsidian'. The Obsidian layer does the renaming and writing.

import type { BrokenLink } from './convert';
import { isExternalOrSpecial, replaceLinks, safeDecode } from './markdown';
import { isHidden, relativePath, resolveRelative } from './paths';

const FALLBACK_NAME = 'page';

/**
 * ADO-safe name for a page or folder (without the `.md`). ADO shows each hyphen in a page file name
 * as a space and does not load pages whose file name has a space, so spaces become hyphens.
 * `#` is not allowed in ADO page names; `/` and `\` cannot appear in a name; leading and trailing
 * dots are not allowed. Runs of hyphens are collapsed. Letter case is kept.
 */
export function adoName(name: string): string {
	const cleaned = name
		.replace(/[#/\\]/g, '')
		.replace(/\s+/g, '-')
		.replace(/-{2,}/g, '-')
		.replace(/^[.-]+|[.-]+$/g, '');
	return cleaned === '' ? FALLBACK_NAME : cleaned;
}

/** A rename of a file or folder. `from` uses the names as they are before any rename in the plan. */
export interface Move {
	from: string;
	to: string;
}

export interface PreparePlan {
	/** Renames to make, in this order: deepest first, so each `from` still exists when its turn comes. */
	moves: Move[];
	/** Pages to create (final paths), so ADO does not show a folder as blank. */
	createPages: string[];
	/** Targets that already exist. When there are any, nothing should be done. */
	clashes: string[];
}

function parentOf(path: string): string {
	const slash = path.lastIndexOf('/');
	return slash === -1 ? '' : path.slice(0, slash);
}

function nameOf(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

function join(folder: string, name: string): string {
	return folder === '' ? name : `${folder}/${name}`;
}

/**
 * Where `path` ends up after `moves`. Works on paths as they were before the moves, because each
 * move's `from` uses the original names of its parent folders (see {@link planPrepare}).
 */
export function movedPath(path: string, moves: readonly Move[]): string {
	let current = path;
	for (const move of moves) {
		if (current === move.from) current = move.to;
		else if (current.startsWith(move.from + '/')) current = move.to + current.slice(move.from.length);
	}
	return current;
}

/**
 * Works out what "Prepare page for ADO" will do for the note at `notePath`:
 * - Rename the note, and every folder above it, to an ADO-safe name. A page and its sub-page folder
 *   (`Page.md` and `Page/`) are always renamed together.
 * - Create a page next to every folder above the note that has none: ADO shows a folder's pages
 *   under the page of the same name, and shows a folder with no page as blank.
 * - Rename the images and other attachments the note links to (`attachments`, vault paths) to
 *   ADO-safe names in the same folder, keeping the extension. `%20` works in ADO, but hyphenated
 *   names are tidier and match pasted images. Notes in `attachments` are ignored.
 * - Report clashes: a target that already exists (other than a change of letter case only), or two
 *   renames with the same target.
 * `exists` says whether a file or folder exists at a path, as things are now.
 */
export function planPrepare(
	notePath: string,
	exists: (path: string) => boolean,
	attachments: readonly string[] = [],
): PreparePlan {
	const moves: Move[] = [];
	const clashes: string[] = [];
	const targets = new Set<string>();

	const addMove = (from: string, to: string): void => {
		if (from === to) return;
		moves.push({ from, to });
		const key = to.toLowerCase();
		if ((exists(to) && key !== from.toLowerCase()) || targets.has(key)) clashes.push(to);
		targets.add(key);
	};

	// Attachments first: they are files, and may sit inside a folder that is renamed later.
	for (const path of new Set(attachments)) {
		const name = nameOf(path);
		const dot = name.lastIndexOf('.');
		const ext = dot > 0 ? name.slice(dot) : '';
		if (ext.toLowerCase() === '.md') continue;
		const stem = dot > 0 ? name.slice(0, dot) : name;
		const safe = adoName(stem);
		if (safe !== stem) addMove(path, join(parentOf(path), safe + ext));
	}

	const renamePageAndFolder = (folder: string, name: string): void => {
		const safe = adoName(name);
		if (safe === name) return;
		if (exists(join(folder, `${name}.md`))) addMove(join(folder, `${name}.md`), join(folder, `${safe}.md`));
		if (exists(join(folder, name))) addMove(join(folder, name), join(folder, safe));
	};

	// The note itself, with its sub-page folder.
	const noteName = nameOf(notePath).replace(/\.md$/i, '');
	renamePageAndFolder(parentOf(notePath), noteName);

	// Every folder above it, deepest first, each with its page.
	const folders = parentOf(notePath).split('/').filter((part) => part !== '');
	for (let depth = folders.length - 1; depth >= 0; depth--) {
		renamePageAndFolder(folders.slice(0, depth).join('/'), folders[depth] ?? '');
	}

	// A page next to every folder above the note that has none.
	const createPages: string[] = [];
	for (let depth = 1; depth <= folders.length; depth++) {
		const folder = folders.slice(0, depth).join('/');
		if (!exists(`${folder}.md`)) createPages.push(`${movedPath(folder, moves)}.md`);
	}

	return { moves, createPages, clashes };
}

/**
 * Updates a `.order` file after a page in its folder was renamed: the line naming the page (its file
 * name without `.md`) is changed. Other lines, and the line breaks, are kept as they were.
 */
export function updateOrder(text: string, oldName: string, newName: string): string {
	return text
		.split(/(\r?\n)/)
		.map((line) => (line.trim() === oldName ? line.replace(oldName, newName) : line))
		.join('');
}

export interface RetargetOptions {
	/** Path of the note whose text this is, before the moves. */
	oldNotePath: string;
	/** Path of the note after the moves (the same, unless it was moved). */
	newNotePath: string;
	/** Every file that moved: old path to new path. */
	moved: ReadonlyMap<string, string>;
	/**
	 * Finds a file from a link, as things are after the moves (for links Obsidian has already
	 * rewritten in its own format). Returns its vault path, or null.
	 */
	resolve: (linkpath: string) => string | null;
	encodeSpaces: boolean;
}

/**
 * Rewrites Markdown links in a note that point to a moved file, so they are relative to the note
 * and in the plugin's format. Handles links still written for the old location (Obsidian's link
 * updater off) and links Obsidian already rewrote in its own format (shortest path, vault path).
 * `[[wikilinks]]` are left to Obsidian. Code is left alone.
 */
export function retargetLinks(text: string, options: RetargetOptions): { text: string; retargeted: number } {
	const { oldNotePath, newNotePath, moved, resolve, encodeSpaces } = options;
	const movedTo = new Set(moved.values());
	// Links written with the wrong letter case still worked in Obsidian, so they follow the move too.
	const byLower = new Map([...moved].map(([from, to]) => [from.toLowerCase(), to]));
	let retargeted = 0;

	const out = replaceLinks(text, (link) => {
		if (link.dest === undefined) return null;
		const dest = link.dest.trim();
		if (isExternalOrSpecial(dest)) return null;

		// A trailing #heading is kept as it is.
		const hash = dest.indexOf('#');
		const pathPart = hash === -1 ? dest : dest.slice(0, hash);
		const anchor = hash === -1 ? '' : dest.slice(hash);
		const decoded = safeDecode(pathPart);
		const relative = /^\.{1,2}[/\\]/.test(decoded);

		let target: string | null = null;
		// Written for the old location: resolve from where the note was, then follow the move.
		const fromOld = relative ? resolveRelative(oldNotePath, decoded) : decoded;
		if (fromOld !== null) target = moved.get(fromOld) ?? byLower.get(fromOld.toLowerCase()) ?? null;
		if (target === null) {
			// Already rewritten by Obsidian: resolve as things are now.
			const now = relative ? resolveRelative(newNotePath, decoded) : resolve(decoded);
			if (now !== null && movedTo.has(now)) target = now;
		}
		if (target === null) return null;

		const rel = relativePath(newNotePath, target, { encodeSpaces }) + anchor;
		if (rel === dest) return null;
		retargeted++;
		return `${link.bang}[${link.label}](${rel}${link.size}${link.title})`;
	});

	return { text: out, retargeted };
}

/**
 * Puts back the text of Markdown links that Obsidian changed when it renamed a file: it turns
 * `[My note](My%20note.md)` into `[My-note](My-note.md)`. `before` is the note as it was. Links are
 * matched by their order, so nothing is changed unless both texts have the same links in number and kind.
 * Text that holds an image or code is left as it is.
 */
export function restoreLabels(before: string, text: string): { text: string; restored: number } {
	const labelsIn = (note: string): (string | null)[] => {
		const labels: (string | null)[] = [];
		replaceLinks(note, (link) => {
			labels.push(link.dest === undefined ? null : link.label);
			return null;
		});
		return labels;
	};
	const was = labelsIn(before);
	const now = labelsIn(text);
	const same = was.length === now.length && was.every((label, i) => (label === null) === (now[i] === null));
	if (!same) return { text, restored: 0 };

	let restored = 0;
	let index = 0;
	const plain = (label: string): boolean => !label.includes('](') && !label.includes('﷐');
	const out = replaceLinks(text, (link) => {
		const label = was[index++];
		if (link.dest === undefined || label === undefined || label === null) return null;
		if (label === link.label || !plain(label) || !plain(link.label)) return null;
		restored++;
		return `${link.bang}[${label}](${link.dest}${link.size}${link.title})`;
	});
	return { text: out, restored };
}

/** A link ADO cannot follow, and the note it is in. */
export interface NoteBrokenLink extends BrokenLink {
	notePath: string;
}

function depthOf(path: string): number {
	return path.split('/').length;
}

/**
 * Works out what "Prepare vault for ADO" will do: the same rules as {@link planPrepare}, for every
 * note and folder in the vault at once, so each is renamed exactly once.
 * - `files` and `folders` are every file and folder path in the vault (not the root).
 * - `linked` is every file some note links to; of those, attachments with unsafe names are renamed.
 *   Other attachments (not linked from anywhere) are left alone.
 * - Renames are deepest first. A page is created next to every folder that holds notes (at any
 *   depth) and has no page of its own; folders of images alone, such as `attachments`, get none.
 * - Anything inside a dot-folder, and dot-files, are left alone.
 */
export function planVaultPrepare(
	files: readonly string[],
	folders: readonly string[],
	linked: readonly string[],
): PreparePlan {
	const fileSet = new Set(files);
	const all = new Set([...files, ...folders]);
	const exists = (path: string): boolean => all.has(path);

	const candidates: Move[] = [];
	const consider = (path: string, keepExtension: boolean): void => {
		if (isHidden(path)) return;
		const name = nameOf(path);
		const dot = keepExtension ? name.lastIndexOf('.') : -1;
		const stem = dot > 0 ? name.slice(0, dot) : name;
		const ext = dot > 0 ? name.slice(dot) : '';
		const safe = adoName(stem);
		if (safe !== stem) candidates.push({ from: path, to: join(parentOf(path), safe + ext) });
	};

	for (const folder of folders) consider(folder, false);
	for (const file of files) if (/\.md$/i.test(file)) consider(file, true);
	for (const file of new Set(linked)) if (fileSet.has(file) && !/\.md$/i.test(file)) consider(file, true);

	// Deepest first; at the same depth, files before folders, then by path (not locale-dependent), so
	// the order is the same on every machine.
	candidates.sort(
		(a, b) =>
			depthOf(b.from) - depthOf(a.from) ||
			Number(fileSet.has(b.from)) - Number(fileSet.has(a.from)) ||
			(a.from < b.from ? -1 : a.from > b.from ? 1 : 0),
	);

	const clashes: string[] = [];
	const targets = new Set<string>();
	for (const move of candidates) {
		// Compare final paths, so two renames into the same renamed folder are caught too.
		const final = movedPath(move.from, candidates).toLowerCase();
		if ((exists(move.to) && move.to.toLowerCase() !== move.from.toLowerCase()) || targets.has(final)) {
			clashes.push(move.to);
		}
		targets.add(final);
	}

	// Folders that hold notes at any depth.
	const withNotes = new Set<string>();
	for (const file of files) {
		if (isHidden(file) || !/\.md$/i.test(file)) continue;
		const parts = file.split('/');
		for (let i = 1; i < parts.length; i++) withNotes.add(parts.slice(0, i).join('/'));
	}
	const createPages = folders
		.filter((folder) => !isHidden(folder) && withNotes.has(folder) && !fileSet.has(`${folder}.md`))
		.map((folder) => `${movedPath(folder, candidates)}.md`)
		.sort();

	return { moves: candidates, createPages, clashes };
}

/** Title ADO shows for a page: its file name with each hyphen as a space. */
function pageTitle(path: string): string {
	return nameOf(path).replace(/\.md$/i, '').replace(/-/g, ' ');
}

/**
 * Text for a landing page Prepare creates: a heading, and a list of the pages directly in its folder.
 * `notes` is every note in the vault, including the pages about to be created.
 */
export function landingPage(page: string, notes: readonly string[], options: { encodeSpaces: boolean }): string {
	const folder = page.replace(/\.md$/i, '');
	const children = [...new Set(notes)]
		.filter((note) => /\.md$/i.test(note) && parentOf(note) === folder)
		.sort((a, b) => (a < b ? -1 : 1));
	const escape = (text: string): string => text.replace(/[[\]]/g, '\\$&');
	const list = children.map((note) => `- [${escape(pageTitle(note))}](${relativePath(page, note, options)})\n`).join('');
	return `# ${pageTitle(page)}\n` + (list === '' ? '' : `\n${list}`);
}

/** A folder's landing page, and the `overview.md` in the folder. */
export interface OverviewPair {
	landing: string;
	overview: string;
}

/**
 * Folders with both a landing page next to them and an `overview.md` inside. If the landing page is
 * empty, ADO shows a blank page for the folder while its text sits in the overview.
 */
export function overviewPairs(files: readonly string[]): OverviewPair[] {
	const byLower = new Map(files.map((path) => [path.toLowerCase(), path]));
	const pairs: OverviewPair[] = [];
	for (const overview of files) {
		if (isHidden(overview) || nameOf(overview).toLowerCase() !== 'overview.md') continue;
		const folder = parentOf(overview);
		const landing = folder === '' ? undefined : byLower.get(`${folder}.md`.toLowerCase());
		if (landing !== undefined) pairs.push({ landing, overview });
	}
	return pairs;
}

export function describeEmptyLanding({ landing, overview }: OverviewPair): string {
	return `${landing} is empty, so ADO shows a blank page, but ${overview} is in its folder. Move the text into ${landing}.`;
}
