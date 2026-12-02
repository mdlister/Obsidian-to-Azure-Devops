import { App, normalizePath, PluginSettingTab, type SettingDefinitionItem } from 'obsidian';
import { PASTE_IMAGE_RENAME_WARNING } from './clash';
import type AdoWikiConverterPlugin from './main';
import { DEFAULT_SETTINGS, type AdoWikiConverterSettings, type ImageSizeStyle } from './core/settings';

export type { AdoWikiConverterSettings } from './core/settings';
export { DEFAULT_SETTINGS, mergeSettings } from './core/settings';

type Key = keyof AdoWikiConverterSettings;

const IMAGE_SIZE_STYLE_LABELS: Record<ImageSizeStyle, string> = {
	obsidian: 'Obsidian (|300)',
	ado: 'Azure DevOps (=300x)',
};

/**
 * The settings tab, declared rather than drawn, so Obsidian lists the settings in its settings search.
 * Needs Obsidian 1.13 or later (D-045).
 */
export class AdoWikiConverterSettingTab extends PluginSettingTab {
	plugin: AdoWikiConverterPlugin;

	constructor(app: App, plugin: AdoWikiConverterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<Key>[] {
		const { plugin } = this;
		// Paste Image Rename's settings may have changed since load, so check again each time the tab is shown.
		void plugin.refreshPasteImageRenameClash().then(() => this.refreshDomState());

		return [
			{
				name: 'Attachments folder',
				desc: 'Vault-relative folder for images. Do not start it with a dot: Obsidian hides dot-folders.',
				aliases: ['images', 'folder'],
				control: { type: 'text', key: 'attachmentsFolder', placeholder: DEFAULT_SETTINGS.attachmentsFolder },
			},
			{
				name: 'Handle paste and drop',
				desc: 'Save pasted or dropped images to the attachments folder and insert a relative link.',
				aliases: ['images'],
				control: { type: 'toggle', key: 'handlePasteAndDrop' },
			},
			{
				// Shown only while Paste image rename would also act on the images this plugin saves.
				name: 'Paste image rename will also ask to rename images',
				desc: PASTE_IMAGE_RENAME_WARNING,
				searchable: false,
				visible: () => plugin.settings.handlePasteAndDrop && plugin.pasteImageRenameClash,
				render: (setting) => {
					setting.settingEl.addClass('ado-wiki-converter-warning');
					setting.addButton((button) =>
						button.setButtonText('Turn off paste and drop here').onClick(async () => {
							await plugin.turnOffPasteAndDrop();
							this.update();
						}),
					);
				},
			},
			{
				name: 'File name pattern',
				desc: 'Name for pasted images. {note} is the note name and {n} is a number that goes up if the name is taken.',
				aliases: ['rename', 'image name'],
				control: { type: 'text', key: 'fileNamePattern', placeholder: DEFAULT_SETTINGS.fileNamePattern },
			},
			{
				name: 'Encode spaces as %20',
				desc: 'Write spaces in link paths as %20. Wiki links with plain spaces do not render.',
				control: { type: 'toggle', key: 'encodeSpaces' },
			},
			{
				name: 'Repair paths on existing Markdown links',
				desc: 'When converting, also fix Markdown image links that have no folder, such as ![](image.png). Prepare for ADO fixes links to pages too.',
				control: { type: 'toggle', key: 'repairPaths' },
			},
			{
				name: 'Convert callouts when preparing',
				desc: 'Prepare turns callouts into quotes with an icon, as ADO cannot show callouts. A command turns them back.',
				aliases: ['callout', 'quote'],
				control: { type: 'toggle', key: 'convertCallouts' },
			},
			{
				name: 'Image size style',
				desc: 'How an image size is written in converted links.',
				control: { type: 'dropdown', key: 'imageSizeStyle', options: IMAGE_SIZE_STYLE_LABELS },
			},
		];
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as Key];
	}

	/** Saves a change. Blank text goes back to the default, and the folder is normalised. */
	async setControlValue(key: string, value: unknown): Promise<void> {
		let saved = value;
		if (key === 'attachmentsFolder' || key === 'fileNamePattern') {
			const trimmed = typeof value === 'string' ? value.trim() : '';
			const fallback = DEFAULT_SETTINGS[key];
			saved = trimmed === '' ? fallback : key === 'attachmentsFolder' ? normalizePath(trimmed) : trimmed;
		}
		Object.assign(this.plugin.settings, { [key]: saved });
		await this.plugin.saveSettings();
		// The warning depends on "Handle paste and drop".
		this.refreshDomState();
	}
}
