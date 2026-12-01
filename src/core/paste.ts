// Helpers for saving pasted and dropped images. Must not import from 'obsidian'.

import { relativePath } from './paths';

// Image types Obsidian can display, and the extension to save each as.
const TYPE_EXTENSIONS: Record<string, string> = {
	'image/avif': 'avif',
	'image/bmp': 'bmp',
	'image/gif': 'gif',
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/svg+xml': 'svg',
	'image/webp': 'webp',
};

const IMAGE_EXTENSIONS = new Set(['avif', 'bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp']);

/**
 * Extension to save a pasted or dropped file as, or null if it is not an image Obsidian can show.
 * A copied file keeps its own extension; a screenshot on the clipboard has only a type.
 */
export function imageExtension(mimeType: string, fileName: string): string | null {
	const dot = fileName.lastIndexOf('.');
	const nameExt = dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase();
	if (IMAGE_EXTENSIONS.has(nameExt)) return nameExt;

	const type = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
	return TYPE_EXTENSIONS[type] ?? null;
}

/**
 * Whether a paste should be handled as images. Excel and Word put text and a picture of it on the
 * clipboard together; then the text is what the user wants, so the paste is left to Obsidian.
 */
export function isImagePaste(plainText: string, imageCount: number): boolean {
	return imageCount > 0 && plainText.trim() === '';
}

/**
 * Whether a drop of files from outside Obsidian should be handled. `extensions` holds the result of
 * `imageExtension()` for each dropped file. One image is enough: the other files are saved and
 * linked with it, because once the drop is taken Obsidian cannot handle the rest.
 * A drop with no images is left to Obsidian.
 */
export function isImageDrop(extensions: readonly (string | null)[]): boolean {
	return extensions.some((ext) => ext !== null);
}

/**
 * Whether a drag from Obsidian's file explorer should be handled. `linkCount` is the number of
 * dragged items and `imageCount` the number that resolved to image files in the vault. Only a drag
 * of images alone is handled; anything else (a note, a PDF, a missing file) is left to Obsidian.
 */
export function isVaultImageDrag(linkCount: number, imageCount: number): boolean {
	return imageCount > 0 && imageCount === linkCount;
}

/** Vault path for a file in the attachments folder. An empty folder or "/" means the vault root. */
export function attachmentPath(folder: string, fileName: string): string {
	const clean = folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
	return clean === '' ? fileName : `${clean}/${fileName}`;
}

/** The Markdown to insert for a saved image. */
export function imageMarkdown(notePath: string, imagePath: string, encodeSpaces: boolean): string {
	return `![](${relativePath(notePath, imagePath, { encodeSpaces })})`;
}

/** The Markdown to insert for a saved file that is not an image: a plain link. */
export function fileMarkdown(notePath: string, filePath: string, label: string, encodeSpaces: boolean): string {
	const safeLabel = label.replace(/[[\]\\]/g, '');
	return `[${safeLabel}](${relativePath(notePath, filePath, { encodeSpaces })})`;
}

/**
 * Link paths for files dragged from Obsidian's own file explorer. Obsidian puts an
 * `obsidian://open?...&file=...` address (or a wikilink) on the drag, one per line.
 * Returns an empty list if any line is not recognised, so the drop is left alone.
 */
export function draggedLinkpaths(text: string): string[] {
	const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
	const paths: string[] = [];
	for (const line of lines) {
		let linkpath: string | null = null;
		if (/^obsidian:\/\//i.test(line)) {
			try {
				linkpath = new URL(line).searchParams.get('file');
			} catch {
				linkpath = null;
			}
		} else {
			linkpath = /^!?\[\[([^\]|#]+)/.exec(line)?.[1] ?? null;
		}
		if (!linkpath) return [];
		paths.push(linkpath);
	}
	return paths;
}
