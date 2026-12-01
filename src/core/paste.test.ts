import { describe, expect, it } from 'vitest';
import { attachmentPath, draggedLinkpaths, fileMarkdown, imageExtension, imageMarkdown, isImageDrop, isImagePaste, isVaultImageDrag } from './paste';

describe('isImagePaste', () => {
	it('is true for images with no text, such as a screenshot or a copied image', () => {
		expect(isImagePaste('', 1)).toBe(true);
		expect(isImagePaste('', 3)).toBe(true);
	});

	it('treats whitespace-only text as no text', () => {
		expect(isImagePaste('  \n', 1)).toBe(true);
	});

	it('is false when there are no images', () => {
		expect(isImagePaste('', 0)).toBe(false);
		expect(isImagePaste('hello', 0)).toBe(false);
	});

	it('is false when text comes with the image, such as cells copied from Excel', () => {
		expect(isImagePaste('Name\tValue', 1)).toBe(false);
	});
});

describe('imageExtension', () => {
	it.each([
		['image/png', 'png'],
		['image/jpeg', 'jpg'],
		['image/gif', 'gif'],
		['image/webp', 'webp'],
		['image/svg+xml', 'svg'],
		['image/bmp', 'bmp'],
		['image/avif', 'avif'],
	])('maps %s to %s', (type, ext) => {
		expect(imageExtension(type, 'image')).toBe(ext);
	});

	it('ignores case and parameters in the type', () => {
		expect(imageExtension('IMAGE/PNG', '')).toBe('png');
		expect(imageExtension('image/png; charset=binary', '')).toBe('png');
	});

	it('prefers the extension of a copied file', () => {
		expect(imageExtension('image/jpeg', 'Holiday.JPEG')).toBe('jpeg');
	});

	it('uses the file name when the type is missing', () => {
		expect(imageExtension('', 'shot.png')).toBe('png');
	});

	it('uses the type when the file name has no image extension', () => {
		expect(imageExtension('image/png', 'clipboard')).toBe('png');
	});

	it('returns null for anything Obsidian cannot show as an image', () => {
		expect(imageExtension('text/plain', 'notes.txt')).toBeNull();
		expect(imageExtension('application/pdf', 'doc.pdf')).toBeNull();
		expect(imageExtension('image/tiff', 'scan.tiff')).toBeNull();
		expect(imageExtension('', '')).toBeNull();
	});
});

describe('attachmentPath', () => {
	it('joins the folder and the file name', () => {
		expect(attachmentPath('attachments', 'Home-1.png')).toBe('attachments/Home-1.png');
		expect(attachmentPath('docs/attachments', 'a.png')).toBe('docs/attachments/a.png');
	});

	it('copes with trailing slashes and backslashes', () => {
		expect(attachmentPath('docs/attachments/', 'a.png')).toBe('docs/attachments/a.png');
		expect(attachmentPath('docs\\attachments', 'a.png')).toBe('docs/attachments/a.png');
	});

	it('puts the file at the vault root when the folder is the root', () => {
		expect(attachmentPath('', 'a.png')).toBe('a.png');
		expect(attachmentPath('/', 'a.png')).toBe('a.png');
	});
});

describe('imageMarkdown', () => {
	it('links to the image relative to the note', () => {
		expect(imageMarkdown('Home.md', 'attachments/Home-1.png', true)).toBe('![](./attachments/Home-1.png)');
		expect(imageMarkdown('Guides/Network/VLANs.md', 'attachments/VLANs-1.png', true)).toBe(
			'![](../../attachments/VLANs-1.png)',
		);
	});

	it('follows the encode spaces setting', () => {
		expect(imageMarkdown('Home.md', 'My images/a b.png', true)).toBe('![](./My%20images/a%20b.png)');
		expect(imageMarkdown('Home.md', 'My images/a b.png', false)).toBe('![](./My images/a b.png)');
	});
});

describe('fileMarkdown', () => {
	it('makes a plain link relative to the note', () => {
		expect(fileMarkdown('A/B/note.md', 'attachments/notes.txt', 'notes.txt', true)).toBe(
			'[notes.txt](../../attachments/notes.txt)',
		);
	});
	it('removes brackets from the label', () => {
		expect(fileMarkdown('n.md', 'a/x.txt', 'a[1].txt', true)).toBe('[a1.txt](./a/x.txt)');
	});
});

describe('draggedLinkpaths', () => {
	it('reads an obsidian address', () => {
		expect(draggedLinkpaths('obsidian://open?vault=Dev&file=attachments%2Fa%20b.png')).toEqual([
			'attachments/a b.png',
		]);
	});
	it('reads the exact text Obsidian 1.15 puts on a drag from the file explorer (#701)', () => {
		// Captured from the console in the docs vault, 17/11/2026.
		expect(draggedLinkpaths('obsidian://open?vault=docs&file=attachments%2Fmlp%20drone%20logo.png')).toEqual([
			'attachments/mlp drone logo.png',
		]);
	});
	it('reads several lines and wikilinks', () => {
		expect(draggedLinkpaths('![[a.png]]\n[[b.png|alias]]')).toEqual(['a.png', 'b.png']);
	});
	it('returns nothing if any line is unrecognised', () => {
		expect(draggedLinkpaths('[[a.png]]\nhello')).toEqual([]);
		expect(draggedLinkpaths('')).toEqual([]);
	});
});

describe('isImageDrop', () => {
	it('is true when at least one dropped file is an image', () => {
		expect(isImageDrop(['png'])).toBe(true);
		expect(isImageDrop([null, 'jpg'])).toBe(true);
	});
	it('is false for no files or no images, so Obsidian handles it', () => {
		expect(isImageDrop([])).toBe(false);
		expect(isImageDrop([null, null])).toBe(false);
	});
});

describe('isVaultImageDrag', () => {
	it('is true only when every dragged item is an image', () => {
		expect(isVaultImageDrag(1, 1)).toBe(true);
		expect(isVaultImageDrag(2, 2)).toBe(true);
	});
	it('is false for a mixed drag, a note, or nothing recognised', () => {
		expect(isVaultImageDrag(2, 1)).toBe(false);
		expect(isVaultImageDrag(1, 0)).toBe(false);
		expect(isVaultImageDrag(0, 0)).toBe(false);
	});
});
