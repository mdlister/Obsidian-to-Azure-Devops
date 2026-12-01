// Detects other plugins that also act on pasted or dropped images. Must not import from 'obsidian'.
// The Obsidian layer reads the config files; these functions only interpret their text.

/** Plugin id of Paste Image Rename (reorx). */
export const PASTE_IMAGE_RENAME_ID = 'obsidian-paste-image-rename';

function parse(json: string | null): unknown {
	if (json === null || json.trim() === '') return null;
	try {
		return JSON.parse(json) as unknown;
	} catch {
		return null;
	}
}

/** Whether a plugin id is in the enabled list read from `community-plugins.json`. */
export function isPluginEnabled(communityPluginsJson: string | null, id: string): boolean {
	const list = parse(communityPluginsJson);
	return Array.isArray(list) && list.includes(id);
}

/**
 * Whether Paste Image Rename's saved settings (its `data.json`) have "Handle all attachments" on.
 * With it off, Paste Image Rename only acts on files named `Pasted image ...`, which this plugin
 * never creates, so there is no clash.
 */
export function handlesAllAttachments(dataJson: string | null): boolean {
	const data = parse(dataJson);
	return typeof data === 'object' && data !== null && (data as Record<string, unknown>).handleAllAttachments === true;
}

/**
 * Whether Paste Image Rename will also prompt to rename every image this plugin saves:
 * it is enabled and "Handle all attachments" is on.
 */
export function pasteImageRenameClashes(communityPluginsJson: string | null, dataJson: string | null): boolean {
	return isPluginEnabled(communityPluginsJson, PASTE_IMAGE_RENAME_ID) && handlesAllAttachments(dataJson);
}
