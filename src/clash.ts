// Obsidian layer for spotting Paste Image Rename. Reads its config files with the public adapter API;
// whether they mean a clash is decided in src/core/clash.ts.

import { App, normalizePath } from 'obsidian';
import { PASTE_IMAGE_RENAME_ID, pasteImageRenameClashes } from './core/clash';

/** Shown in the notice on load and in the settings tab. */
export const PASTE_IMAGE_RENAME_WARNING =
	'Paste image rename has "Handle all attachments" turned on, so it will also ask to rename every image ' +
	'this plugin saves. Best: disable Paste image rename in Settings → Community plugins, or turn off its ' +
	'"Handle all attachments". Or turn off paste and drop in this plugin instead.';

/** Text of a file in the vault's config folder, or null if it is missing or cannot be read. */
export async function readConfigFile(app: App, relativePath: string): Promise<string | null> {
	const path = normalizePath(`${app.vault.configDir}/${relativePath}`);
	try {
		return (await app.vault.adapter.exists(path)) ? await app.vault.adapter.read(path) : null;
	} catch {
		return null;
	}
}

/** Whether Paste Image Rename is enabled with "Handle all attachments" on. */
export async function readPasteImageRenameClash(app: App): Promise<boolean> {
	const [communityPlugins, data] = await Promise.all([
		readConfigFile(app, 'community-plugins.json'),
		readConfigFile(app, `plugins/${PASTE_IMAGE_RENAME_ID}/data.json`),
	]);
	return pasteImageRenameClashes(communityPlugins, data);
}
