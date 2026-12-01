// Obsidian layer for pasted images: reads the clipboard, saves the files and inserts the links.

import { App, Editor, MarkdownView, normalizePath, Notice, TFile, TFolder } from 'obsidian';
import { nextFileName, uniqueFileName } from './core/naming';
import {
	attachmentPath,
	draggedLinkpaths,
	fileMarkdown,
	imageExtension,
	imageMarkdown,
	isImageDrop,
	isImagePaste,
	isVaultImageDrag,
} from './core/paste';
import type { AdoWikiConverterSettings } from './settings';

interface PastedImage {
	file: File;
	ext: string;
}

/** A file to save: an image (`ext` set) or any other file (`ext` null). */
interface SavedFile {
	file: File;
	ext: string | null;
}

function imagesFrom(data: DataTransfer | null): PastedImage[] {
	const images: PastedImage[] = [];
	for (const file of Array.from(data?.files ?? [])) {
		const ext = imageExtension(file.type, file.name);
		if (ext !== null) images.push({ file, ext });
	}
	return images;
}

/**
 * Handles an `editor-paste` event. Does nothing unless the setting is on, no other plugin has
 * handled the event, and the clipboard holds images without text.
 */
export function handlePaste(
	app: App,
	settings: AdoWikiConverterSettings,
	evt: ClipboardEvent,
	editor: Editor,
	note: TFile | null,
): void {
	if (!settings.handlePasteAndDrop || evt.defaultPrevented || !note) return;

	const images = imagesFrom(evt.clipboardData);
	if (!isImagePaste(evt.clipboardData?.getData('text/plain') ?? '', images.length)) return;

	// Must be called before any await, or Obsidian will also paste the image.
	evt.preventDefault();
	void saveAndLink(app, settings, images, editor, note);
}

/**
 * Handles an `editor-drop` event. Does nothing unless the setting is on and no other plugin has
 * handled the event. Two kinds of drop are handled:
 * - Files dragged in from outside Obsidian, when at least one is an image. Images are saved to the
 *   attachments folder and embedded; any other files in the same drop are saved there too and linked.
 * - Images dragged from Obsidian's own file explorer, if `editor-drop` is ever fired for them. In
 *   practice Obsidian does not fire it for those, so handleExplorerDrop catches them first.
 * The link goes in at the cursor, because the public API cannot give the drop position.
 */
export function handleDrop(
	app: App,
	settings: AdoWikiConverterSettings,
	evt: DragEvent,
	editor: Editor,
	note: TFile | null,
): void {
	if (!settings.handlePasteAndDrop || evt.defaultPrevented || !note) return;
	const data = evt.dataTransfer;
	if (!data) return;

	const files = Array.from(data.files);
	if (files.length > 0) {
		const items: SavedFile[] = files.map((file) => ({ file, ext: imageExtension(file.type, file.name) }));
		if (!isImageDrop(items.map((item) => item.ext))) return;

		// Must be called before any await, or Obsidian will also handle the drop.
		evt.preventDefault();
		void saveAndLink(app, settings, items, editor, note);
		return;
	}

	linkVaultImages(app, settings, evt, editor, note);
}

/**
 * Handles a drop of images dragged from Obsidian's own file explorer. Obsidian inserts its own
 * `![[...]]` for these and never fires `editor-drop`, so this listens on the document in the capture
 * phase, before Obsidian sees the drop. Only drops into a note in editing mode, of images alone, are
 * handled; anything else (a note, a PDF, a drop on the file list) carries on to Obsidian.
 */
export function handleExplorerDrop(app: App, settings: AdoWikiConverterSettings, evt: DragEvent): void {
	if (!settings.handlePasteAndDrop || evt.defaultPrevented) return;
	// Files from outside Obsidian are handled by `editor-drop` (handleDrop).
	if (!evt.dataTransfer || evt.dataTransfer.files.length > 0) return;
	const target = evt.target as Node | null;
	if (!target) return;

	const view = app.workspace
		.getLeavesOfType('markdown')
		.map((leaf) => leaf.view)
		.find(
			(candidate): candidate is MarkdownView =>
				candidate instanceof MarkdownView &&
				candidate.getMode() === 'source' &&
				candidate.contentEl.contains(target),
		);
	if (!view?.file) return;

	// Stop Obsidian's own handler from inserting `![[...]]` as well.
	if (linkVaultImages(app, settings, evt, view.editor, view.file)) evt.stopPropagation();
}

/**
 * Links images that are already in the vault, read from the drag data, at the cursor. They stay
 * where they are. Returns false, and leaves the event alone, unless every dragged item is an image.
 */
function linkVaultImages(
	app: App,
	settings: AdoWikiConverterSettings,
	evt: DragEvent,
	editor: Editor,
	note: TFile,
): boolean {
	const linkpaths = draggedLinkpaths(evt.dataTransfer?.getData('text/plain') ?? '');
	const existing = linkpaths.map((linkpath) => app.metadataCache.getFirstLinkpathDest(linkpath, note.path));
	const images = existing.filter((file): file is TFile => file !== null && imageExtension('', file.name) !== null);
	if (!isVaultImageDrag(linkpaths.length, images.length)) return false;

	evt.preventDefault();
	editor.replaceSelection(
		images.map((image) => imageMarkdown(note.path, image.path, settings.encodeSpaces)).join('\n'),
	);
	return true;
}

async function attachmentsFolder(app: App, path: string): Promise<TFolder> {
	if (path === '/' || path === '') return app.vault.getRoot();
	const existing = app.vault.getAbstractFileByPath(path);
	if (existing instanceof TFolder) return existing;
	if (existing) throw new Error(`"${path}" is a file, not a folder.`);
	return app.vault.createFolder(path);
}

async function saveAndLink(
	app: App,
	settings: AdoWikiConverterSettings,
	items: SavedFile[],
	editor: Editor,
	note: TFile,
): Promise<void> {
	try {
		const folderPath = normalizePath(settings.attachmentsFolder);
		const folder = await attachmentsFolder(app, folderPath);
		const taken = folder.children.map((child) => child.name);
		const links: string[] = [];

		for (const { file, ext } of items) {
			const name =
				ext === null
					? uniqueFileName(file.name, taken)
					: nextFileName(settings.fileNamePattern, note.basename, taken, ext);
			const path = normalizePath(attachmentPath(folder.path, name));
			await app.vault.createBinary(path, await file.arrayBuffer());
			taken.push(name);
			links.push(
				ext === null
					? fileMarkdown(note.path, path, name, settings.encodeSpaces)
					: imageMarkdown(note.path, path, settings.encodeSpaces),
			);
		}

		editor.replaceSelection(links.join('\n'));
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		new Notice(`Could not save the pasted or dropped file. ${message}`);
	}
}
