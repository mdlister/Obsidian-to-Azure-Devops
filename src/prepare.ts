// Obsidian layer for "Prepare page for ADO" and "Prepare vault for ADO": asks first, then renames,
// creates pages, fixes links, and converts image embeds and page links.

import { App, Editor, MarkdownView, normalizePath, Notice, TFile, TFolder } from 'obsidian';
import { readConfigFile } from './clash';
import { linkSettingWarnings } from './core/appConfig';
import { calloutsToAdo } from './core/callouts';
import { convertEmbeds, createVaultIndex, type ConvertOptions, type Resolver, type VaultIndex } from './core/convert';
import { lineEdits } from './core/edits';
import {
	describeEmptyLanding,
	landingPage,
	movedPath,
	overviewPairs,
	planPrepare,
	planVaultPrepare,
	restoreLabels,
	retargetLinks,
	updateOrder,
	type Move,
	type NoteBrokenLink,
	type PreparePlan,
	type RetargetOptions,
} from './core/prepare';
import { buildPreview, describeDone, groupFixes, type NoteChanges } from './core/preview';
import { ConfirmPrepareModal, ResultModal } from './prompts';
import type { AdoWikiConverterSettings } from './settings';

/** What a plan touches beyond its own renames: every moved file, and the notes whose links need fixing. */
interface Impact {
	/** Every file that will move (renamed files, and everything inside renamed folders): old to new. */
	moved: Map<string, string>;
	/** Notes whose links may need fixing: notes linking to a moved file, and the moved notes. Old paths. */
	sources: Set<string>;
}

/** Embeds and page links to convert and links to repair in one note, worked out before any rename. */
interface NoteConversion extends NoteChanges {
	/**
	 * Where each link resolved before the renames. A link Obsidian's own updater did not rewrite
	 * (updater off) no longer resolves after its file is renamed, so it is followed through the move.
	 */
	resolved: Map<string, string | null>;
}

interface Conversions {
	/** Notes with links to convert or repair, or with embeds that could not be found. Old paths. */
	notes: Map<string, NoteConversion>;
	/** Links ADO cannot follow, across every note. */
	broken: NoteBrokenLink[];
}

/** Every file and folder in the vault, as things are now. */
function indexVault(app: App): VaultIndex {
	const { files, folders } = vaultPaths(app);
	return createVaultIndex(files, folders);
}

function vaultPaths(app: App): { files: string[]; folders: string[] } {
	const files: string[] = [];
	const folders: string[] = [];
	for (const item of app.vault.getAllLoadedFiles()) {
		if (item instanceof TFile) files.push(item.path);
		else if (item instanceof TFolder && !item.isRoot()) folders.push(item.path);
	}
	return { files, folders };
}

function convertOptions(
	app: App,
	settings: AdoWikiConverterSettings,
	notePath: string,
	vault: VaultIndex,
): ConvertOptions {
	return {
		notePath,
		encodeSpaces: settings.encodeSpaces,
		repairPaths: settings.repairPaths,
		imageSizeStyle: settings.imageSizeStyle,
		vault,
		headingsOf: (path) => {
			const file = app.vault.getAbstractFileByPath(path);
			const cache = file instanceof TFile ? app.metadataCache.getFileCache(file) : null;
			return (cache?.headings ?? []).map((heading) => heading.heading);
		},
	};
}

/**
 * The editor showing `file`, if it is the open note in editing mode. Changes there go through the
 * Editor API so Ctrl+Z undoes them. The editor behind reading view does not show changes, so a note
 * in reading view is edited with `Vault.process()` instead.
 */
export function editorFor(view: MarkdownView | null, file: TFile): Editor | null {
	return view?.file === file && view.getMode() === 'source' ? view.editor : null;
}

/** Runs the converter over each note, as things are now, to count what will change. */
async function planConversions(
	app: App,
	settings: AdoWikiConverterSettings,
	view: MarkdownView | null,
	files: readonly TFile[],
): Promise<Conversions> {
	const notes = new Map<string, NoteConversion>();
	const broken: NoteBrokenLink[] = [];
	const vault = indexVault(app);
	for (const file of files) {
		const text = editorFor(view, file)?.getValue() ?? (await app.vault.cachedRead(file));
		const resolved = new Map<string, string | null>();
		const resolver: Resolver = (linkpath) => {
			const path = app.metadataCache.getFirstLinkpathDest(linkpath, file.path)?.path ?? null;
			resolved.set(linkpath, path);
			return path;
		};
		const result = convertEmbeds(text, resolver, convertOptions(app, settings, file.path, vault));
		const callouts = settings.convertCallouts ? calloutsToAdo(text).callouts : [];
		const { images, links, missing } = result;
		if (images.length + links.length + callouts.length + missing.length > 0) {
			notes.set(file.path, { images, links, callouts, missing, resolved });
		}
		for (const link of result.broken) {
			// Obsidian does not index dot-folders such as ADO's .attachments, so look on disk.
			const { hiddenPath } = link;
			if (hiddenPath !== undefined && (await app.vault.adapter.exists(normalizePath(hiddenPath), true))) continue;
			broken.push({ ...link, notePath: file.path });
		}
	}
	return { notes, broken };
}

/** Things to tell the user that do not stop a page working: Obsidian's link settings, and empty landing pages. */
async function findWarnings(app: App, inScope: (landing: string) => boolean): Promise<string[]> {
	const warnings = linkSettingWarnings(await readConfigFile(app, 'app.json'));
	for (const pair of overviewPairs(vaultPaths(app).files)) {
		if (!inScope(pair.landing)) continue;
		const file = app.vault.getAbstractFileByPath(pair.landing);
		if (!(file instanceof TFile)) continue;
		if ((await app.vault.cachedRead(file)).trim() === '') warnings.push(describeEmptyLanding(pair));
	}
	return warnings;
}

/** Worked out before anything is renamed, while the links still resolve. */
function impactOf(app: App, plan: PreparePlan): Impact {
	const moved = new Map<string, string>();
	for (const file of app.vault.getFiles()) {
		const to = movedPath(file.path, plan.moves);
		if (to !== file.path) moved.set(file.path, to);
	}

	const sources = new Set<string>();
	for (const [source, targets] of Object.entries(app.metadataCache.resolvedLinks)) {
		if (Object.keys(targets).some((target) => moved.has(target))) sources.add(source);
	}
	for (const path of moved.keys()) if (path.endsWith('.md')) sources.add(path);

	return { moved, sources };
}

/** Says how things stand after Prepare, or when there is nothing it can do. */
function showResult(app: App, done: readonly string[], left: Conversions, warnings: readonly string[]): void {
	new ResultModal(app, done, groupFixes(left.notes, left.broken), warnings).open();
}

/** Stops on a clash, says so if there is nothing to do, and otherwise asks before running the plan. */
async function confirmAndRun(
	app: App,
	settings: AdoWikiConverterSettings,
	title: string,
	plan: PreparePlan,
	view: MarkdownView | null,
	notes: readonly TFile[],
	readyMessage: string,
	inScope: (landing: string) => boolean,
): Promise<void> {
	if (plan.clashes.length > 0) {
		new Notice(`${title}: ${plan.clashes.join(', ')} already exists. Nothing was changed.`);
		return;
	}
	const conversions = await planConversions(app, settings, view, notes);
	const warnings = await findWarnings(app, inScope);
	const preview = buildPreview(plan, conversions.notes, conversions.broken);
	if (preview.pages.length + preview.otherRenames.length + preview.createPages.length === 0) {
		if (preview.fixes.length > 0) {
			showResult(app, [], conversions, warnings);
			return;
		}
		new Notice(`${readyMessage} There was nothing to change.`);
		for (const warning of warnings) new Notice(warning, 10000);
		return;
	}
	const impact = impactOf(app, plan);
	new ConfirmPrepareModal(app, title, preview, warnings, () => {
		void runPrepare(app, settings, view, plan, impact, conversions, notes, warnings);
	}).open();
}

/**
 * "Prepare page for ADO" for the note in `view`: the note, the folders above it, the images it
 * links to, and its image embeds and links.
 */
export async function preparePage(app: App, settings: AdoWikiConverterSettings, view: MarkdownView): Promise<void> {
	const note = view.file;
	if (!note) return;

	const exists = (path: string): boolean => app.vault.getAbstractFileByPath(normalizePath(path)) !== null;
	// Files the note links to or embeds, as Obsidian resolved them. Notes among them are ignored.
	const linked = Object.keys(app.metadataCache.resolvedLinks[note.path] ?? {});
	const plan = planPrepare(note.path, exists, linked);
	const folder = `${note.path.replace(/\.md$/i, '')}/`;
	await confirmAndRun(
		app,
		settings,
		'Prepare page for ADO',
		plan,
		view,
		[note],
		'This page is ready for ADO.',
		// The note's own page, and the pages of the folders above it.
		(landing) => folder.startsWith(landing.replace(/\.md$/i, '/')),
	);
}

/**
 * "Prepare vault for ADO": every note and folder in the vault, every image a note links to, and the
 * image embeds and links in every note.
 */
export async function prepareVault(app: App, settings: AdoWikiConverterSettings): Promise<void> {
	const { files, folders } = vaultPaths(app);
	const linked = new Set<string>();
	for (const targets of Object.values(app.metadataCache.resolvedLinks)) {
		for (const target of Object.keys(targets)) linked.add(target);
	}

	const plan = planVaultPrepare(files, folders, [...linked]);
	// The open note, if any, is edited through the Editor API so Ctrl+Z undoes its link changes.
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	const notes = app.vault.getMarkdownFiles();
	await confirmAndRun(
		app,
		settings,
		'Prepare vault for ADO',
		plan,
		view,
		notes,
		'The vault is ready for ADO.',
		() => true,
	);
}

function parentOf(path: string): string {
	const slash = path.lastIndexOf('/');
	return slash === -1 ? '' : path.slice(0, slash);
}

function pageName(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');
}

/**
 * Updates the `.order` file in the renamed item's folder, if there is one. Obsidian does not track
 * dot-files, so there is no TFile for `Vault.process()`; the adapter is the only way to edit it.
 */
async function renameInOrder(app: App, move: Move): Promise<void> {
	const folder = parentOf(move.from);
	const orderPath = normalizePath(folder === '' ? '.order' : `${folder}/.order`);
	if (!(await app.vault.adapter.exists(orderPath))) return;

	const text = await app.vault.adapter.read(orderPath);
	const updated = updateOrder(text, pageName(move.from), pageName(move.to));
	if (updated !== text) await app.vault.adapter.write(orderPath, updated);
}

/** Applies new text to the open note through the Editor API, in one transaction, changed lines only. */
function applyToEditor(editor: Editor, before: string, after: string): void {
	const edits = lineEdits(before, after);
	editor.transaction({
		changes: edits
			? edits.map((edit) => ({
					from: { line: edit.line, ch: 0 },
					to: { line: edit.line, ch: edit.oldText.length },
					text: edit.newText,
				}))
			: [{ from: { line: 0, ch: 0 }, to: editor.offsetToPos(before.length), text: after }],
	});
}

/** Switches a note in reading view to editing view, so its changes show and Ctrl+Z undoes them. */
export async function switchToEditing(view: MarkdownView): Promise<void> {
	if (view.getMode() !== 'preview') return;
	await view.setState({ ...view.getState(), mode: 'source' }, { history: false });
}

/** Rewrites a note with `change`, in the editor if it is open there. Returns how many links changed. */
export async function editNote(
	app: App,
	view: MarkdownView | null,
	file: TFile,
	change: (text: string) => { text: string; changed: number },
): Promise<number> {
	const editor = editorFor(view, file);
	if (editor) {
		const before = editor.getValue();
		const result = change(before);
		if (result.changed > 0) applyToEditor(editor, before, result.text);
		return result.changed;
	}
	let changed = 0;
	await app.vault.process(file, (text) => {
		const result = change(text);
		changed = result.changed;
		return result.text;
	});
	return changed;
}

async function runPrepare(
	app: App,
	settings: AdoWikiConverterSettings,
	view: MarkdownView | null,
	plan: PreparePlan,
	impact: Impact,
	conversions: Conversions,
	notes: readonly TFile[],
	warnings: readonly string[],
): Promise<void> {
	try {
		// Obsidian's link updater changes the text of a link that is the old file name, so keep the text as it was.
		const before = new Map<string, string>();
		if (plan.moves.length > 0) {
			for (const path of impact.sources) {
				const file = app.vault.getAbstractFileByPath(path);
				if (!(file instanceof TFile)) continue;
				before.set(path, editorFor(view, file)?.getValue() ?? (await app.vault.read(file)));
			}
		}

		// Deepest first, so each `from` still exists when its turn comes.
		for (const move of plan.moves) {
			const item = app.vault.getAbstractFileByPath(move.from);
			if (!item) throw new Error(`"${move.from}" is no longer there.`);
			await app.fileManager.renameFile(item, move.to);
			await renameInOrder(app, move);
		}

		let created = 0;
		const pages = [...app.vault.getMarkdownFiles().map((file) => file.path), ...plan.createPages];
		for (const page of plan.createPages) {
			if (app.vault.getAbstractFileByPath(page)) continue;
			await app.vault.create(page, landingPage(page, pages, { encodeSpaces: settings.encodeSpaces }));
			created++;
		}

		let linksFixed = 0;
		let callouts = 0;
		const notesChanged = new Set<string>();
		const fileAt = (oldPath: string): TFile | null => {
			const file = app.vault.getAbstractFileByPath(movedPath(oldPath, plan.moves));
			return file instanceof TFile ? file : null;
		};

		// Markdown links to files that moved, and the text of those links.
		for (const oldPath of impact.sources) {
			const file = fileAt(oldPath);
			if (!file) continue;
			const options: RetargetOptions = {
				oldNotePath: oldPath,
				newNotePath: file.path,
				moved: impact.moved,
				encodeSpaces: settings.encodeSpaces,
				resolve: (linkpath) => app.metadataCache.getFirstLinkpathDest(linkpath, file.path)?.path ?? null,
			};
			const fixed = await editNote(app, view, file, (text) => {
				const labels = restoreLabels(before.get(oldPath) ?? text, text);
				const result = retargetLinks(labels.text, options);
				// Often the same links, so not added together.
				return { text: result.text, changed: Math.max(labels.restored, result.retargeted) };
			});
			if (fixed > 0) {
				linksFixed += fixed;
				notesChanged.add(file.path);
			}
		}

		// Embeds, page links, link repairs and callouts, last, so each path is worked out from where the note and image ended up.
		const vault = indexVault(app);
		const movedFrom = new Map([...impact.moved].map(([from, to]) => [to, from]));
		for (const [oldPath, conversion] of conversions.notes) {
			const file = fileAt(oldPath);
			if (!file) continue;
			const resolver: Resolver = (linkpath) => {
				const before = conversion.resolved.get(linkpath);
				if (before) return impact.moved.get(before) ?? before;
				return app.metadataCache.getFirstLinkpathDest(linkpath, file.path)?.path ?? null;
			};
			const options: ConvertOptions = {
				...convertOptions(app, settings, file.path, vault),
				renamedFrom: (path) => movedFrom.get(path),
			};
			let found = 0;
			const fixed = await editNote(app, view, file, (text) => {
				const result = convertEmbeds(text, resolver, options);
				const quotes = settings.convertCallouts ? calloutsToAdo(result.text) : { text: result.text, callouts: [] };
				found = quotes.callouts.length;
				return { text: quotes.text, changed: result.converted + result.repaired + found };
			});
			if (fixed > 0) {
				linksFixed += fixed - found;
				callouts += found;
				notesChanged.add(file.path);
			}
		}

		// Check what is left as things are now, in every note asked for, not only those that changed.
		const left = await planConversions(app, settings, view, notes);
		const done = describeDone({
			renamed: plan.moves.length,
			created,
			linksFixed,
			callouts,
			notesChanged: notesChanged.size,
		});
		showResult(app, done, left, warnings);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		new Notice(`Prepare for ADO stopped part way: ${message} Check the changes so far, or use git to undo them.`);
	}
}
