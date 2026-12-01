// Interprets Obsidian's own link settings. Must not import from 'obsidian': the layer reads the file.

/**
 * Warnings about the vault's link settings, from the text of `app.json` (null if there is no such file).
 * Obsidian only saves settings that were changed: by default it writes `[[wikilinks]]` with the shortest
 * path, and neither works in ADO. No warning is given for a file that cannot be read.
 */
export function linkSettingWarnings(appJson: string | null): string[] {
	let config: unknown = {};
	if (appJson !== null && appJson.trim() !== '') {
		try {
			config = JSON.parse(appJson) as unknown;
		} catch {
			return [];
		}
	}
	if (typeof config !== 'object' || config === null || Array.isArray(config)) return [];
	const { useMarkdownLinks, newLinkFormat } = config as Record<string, unknown>;

	const warnings: string[] = [];
	if (useMarkdownLinks !== true) {
		warnings.push('Obsidian is set to write [[wikilinks]], which ADO cannot read. Turn off "Use [[Wikilinks]]" in Settings → Files and links.');
	}
	if (newLinkFormat !== 'relative') {
		warnings.push('Obsidian is not set to write relative links, so new links may not work in ADO. Set "New link format" to "Relative path to file" in Settings → Files and links.');
	}
	return warnings;
}
