// Groups what Prepare will do, or could not do, by page, for its prompts. Must not import from 'obsidian'.

import type { BrokenReason } from './convert';
import type { Move, NoteBrokenLink } from './prepare';

/** What will change in the text of one note, each item as it is written now. */
export interface NoteChanges {
	/** Embeds and links of images and other files. */
	images: readonly string[];
	/** Links to pages and headings. */
	links: readonly string[];
	callouts: readonly string[];
	/** Embedded files that could not be found. */
	missing: readonly string[];
}

/** Everything Prepare will do to one page. */
export interface PagePreview {
	/** Path of the page now. */
	path: string;
	/** Its new file name, if the page itself is renamed. */
	renamedTo?: string;
	images: readonly string[];
	links: readonly string[];
	callouts: readonly string[];
	/** How many changes there are. */
	total: number;
}

export interface FixItem {
	/** The link as written. */
	link: string;
	/** What is wrong, and what to do about it. */
	advice: string;
}

/** The links on one page that the user has to fix. */
export interface PageFixes {
	path: string;
	items: FixItem[];
}

export interface Preview {
	/** Pages that will change, most changes first. */
	pages: PagePreview[];
	/** Folders, images and other files that will be renamed. */
	otherRenames: readonly Move[];
	createPages: readonly string[];
	/** Pages with links to fix by hand, most first. */
	fixes: PageFixes[];
}

const ADVICE: Record<BrokenReason, string> = {
	missing: 'Nothing was found. Check the name and folder, or remove the link.',
	folder: 'This goes to a folder. Link to a page instead.',
	'above-root': 'This goes above the top of the vault. Take out a "../".',
	path: 'The folder or letter case is wrong. Correct it, or turn on "Repair paths" in the settings.',
};
const MISSING_FILE_ADVICE = 'The file was not found. Add it to the vault, or remove the link.';

function isNote(path: string): boolean {
	return /\.md$/i.test(path);
}

function nameOf(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

function byPath(a: { path: string }, b: { path: string }): number {
	return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

/** The links to fix by hand, by page, most first. */
export function groupFixes(
	notes: ReadonlyMap<string, Pick<NoteChanges, 'missing'>>,
	broken: readonly NoteBrokenLink[],
): PageFixes[] {
	const pages = new Map<string, FixItem[]>();
	const add = (path: string, item: FixItem): void => {
		const items = pages.get(path);
		if (items) items.push(item);
		else pages.set(path, [item]);
	};
	for (const [path, note] of notes) {
		for (const file of note.missing) add(path, { link: `![[${file}]]`, advice: MISSING_FILE_ADVICE });
	}
	for (const link of broken) add(link.notePath, { link: link.link, advice: ADVICE[link.reason] });
	return [...pages]
		.map(([path, items]) => ({ path, items }))
		.sort((a, b) => b.items.length - a.items.length || byPath(a, b));
}

/** Everything Prepare will do, grouped by page. */
export function buildPreview(
	plan: { moves: readonly Move[]; createPages: readonly string[] },
	notes: ReadonlyMap<string, NoteChanges>,
	broken: readonly NoteBrokenLink[],
): Preview {
	const renamed = new Map(plan.moves.filter((move) => isNote(move.from)).map((move) => [move.from, move.to]));
	const pages: PagePreview[] = [];
	for (const path of new Set([...renamed.keys(), ...notes.keys()])) {
		const to = renamed.get(path);
		const note = notes.get(path);
		const images = note?.images ?? [];
		const links = note?.links ?? [];
		const callouts = note?.callouts ?? [];
		const total = (to === undefined ? 0 : 1) + images.length + links.length + callouts.length;
		if (total === 0) continue;
		pages.push({ path, ...(to === undefined ? {} : { renamedTo: nameOf(to) }), images, links, callouts, total });
	}
	pages.sort((a, b) => b.total - a.total || byPath(a, b));
	return {
		pages,
		otherRenames: plan.moves.filter((move) => !isNote(move.from)),
		createPages: plan.createPages,
		fixes: groupFixes(notes, broken),
	};
}

export function countOf(n: number, one: string, many: string): string {
	return `${n} ${n === 1 ? one : many}`;
}

/** Short totals for the top of the preview, such as "2 pages to rename". Only those that are not zero. */
export function summarise(preview: Preview): string[] {
	const sum = (pick: (page: PagePreview) => number): number => preview.pages.reduce((n, page) => n + pick(page), 0);
	const totals: [number, string, string][] = [
		[sum((page) => (page.renamedTo === undefined ? 0 : 1)), 'page to rename', 'pages to rename'],
		[preview.otherRenames.length, 'folder or file to rename', 'folders and files to rename'],
		[preview.createPages.length, 'page to create', 'pages to create'],
		[sum((page) => page.images.length), 'image link to convert', 'image links to convert'],
		[sum((page) => page.links.length), 'page link to convert', 'page links to convert'],
		[sum((page) => page.callouts.length), 'callout to convert', 'callouts to convert'],
		[countFixes(preview.fixes), 'link for you to fix', 'links for you to fix'],
	];
	return totals.filter(([n]) => n > 0).map(([n, one, many]) => countOf(n, one, many));
}

export function countFixes(fixes: readonly PageFixes[]): number {
	return fixes.reduce((n, page) => n + page.items.length, 0);
}

export interface Done {
	renamed: number;
	created: number;
	/** Links retargeted after a rename, embeds and links converted, and links repaired. */
	linksFixed: number;
	callouts: number;
	/** Notes whose text changed. */
	notesChanged: number;
}

/** What Prepare did, for the prompt it ends with. */
export function describeDone(done: Done): string[] {
	const lines: string[] = [];
	if (done.renamed > 0) lines.push(`Renamed ${countOf(done.renamed, 'page, folder or file', 'pages, folders and files')}`);
	if (done.created > 0) lines.push(`Created ${countOf(done.created, 'page', 'pages')}`);
	if (done.linksFixed > 0) lines.push(`Updated ${countOf(done.linksFixed, 'link', 'links')}`);
	if (done.callouts > 0) lines.push(`Converted ${countOf(done.callouts, 'callout', 'callouts')}`);
	if (done.notesChanged > 0) lines.push(`Changed the text of ${countOf(done.notesChanged, 'page', 'pages')}`);
	return lines;
}
