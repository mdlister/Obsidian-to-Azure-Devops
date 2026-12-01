// Plugin settings and how saved data is merged with the defaults.
// Must not import from 'obsidian'. Path normalisation happens in the Obsidian layer.

/** How an image size is written. Obsidian: `![|300](path)`. ADO: `![](path =300x)`. */
export type ImageSizeStyle = 'obsidian' | 'ado';

export const IMAGE_SIZE_STYLES: readonly ImageSizeStyle[] = ['obsidian', 'ado'];

export interface AdoWikiConverterSettings {
	/** Vault-relative folder that holds images. */
	attachmentsFolder: string;
	/** Handle paste and drop of images in the editor. */
	handlePasteAndDrop: boolean;
	/** Name for pasted images. `{note}` is the note name, `{n}` a counter. */
	fileNamePattern: string;
	/** Encode spaces in link paths as `%20`. */
	encodeSpaces: boolean;
	/** Fix the path on existing Markdown links: to images and attachments, and, in Prepare, to pages. */
	repairPaths: boolean;
	imageSizeStyle: ImageSizeStyle;
	/** Prepare also turns callouts into quotes that ADO can show. */
	convertCallouts: boolean;
}

export const DEFAULT_SETTINGS: Readonly<AdoWikiConverterSettings> = Object.freeze({
	attachmentsFolder: 'attachments',
	handlePasteAndDrop: true,
	fileNamePattern: '{note}-{n}',
	encodeSpaces: true,
	repairPaths: true,
	imageSizeStyle: 'obsidian',
	convertCallouts: true,
});

function text(value: unknown, fallback: string): string {
	if (typeof value !== 'string') return fallback;
	const trimmed = value.trim();
	return trimmed === '' ? fallback : trimmed;
}

function flag(value: unknown, fallback: boolean): boolean {
	return typeof value === 'boolean' ? value : fallback;
}

function isImageSizeStyle(value: unknown): value is ImageSizeStyle {
	return IMAGE_SIZE_STYLES.includes(value as ImageSizeStyle);
}

/**
 * Builds a full settings object from whatever `loadData()` returned.
 * Missing, blank or wrong-type values fall back to the default, and unknown keys are dropped.
 */
export function mergeSettings(saved: unknown): AdoWikiConverterSettings {
	const d = DEFAULT_SETTINGS;
	const s: Record<string, unknown> =
		typeof saved === 'object' && saved !== null && !Array.isArray(saved)
			? (saved as Record<string, unknown>)
			: {};

	return {
		attachmentsFolder: text(s.attachmentsFolder, d.attachmentsFolder),
		handlePasteAndDrop: flag(s.handlePasteAndDrop, d.handlePasteAndDrop),
		fileNamePattern: text(s.fileNamePattern, d.fileNamePattern),
		encodeSpaces: flag(s.encodeSpaces, d.encodeSpaces),
		repairPaths: flag(s.repairPaths, d.repairPaths),
		imageSizeStyle: isImageSizeStyle(s.imageSizeStyle) ? s.imageSizeStyle : d.imageSizeStyle,
		convertCallouts: flag(s.convertCallouts, d.convertCallouts),
	};
}
