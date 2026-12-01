import { App, normalizePath, PluginSettingTab, Setting, type ToggleComponent } from 'obsidian';
import { PASTE_IMAGE_RENAME_WARNING } from './clash';
import type AdoWikiConverterPlugin from './main';
import { DEFAULT_SETTINGS, type ImageSizeStyle } from './core/settings';

export type { AdoWikiConverterSettings } from './core/settings';
export { DEFAULT_SETTINGS, mergeSettings } from './core/settings';

const IMAGE_SIZE_STYLE_LABELS: Record<ImageSizeStyle, string> = {
	obsidian: 'Obsidian (|300)',
	ado: 'Azure DevOps (=300x)',
};

export class AdoWikiConverterSettingTab extends PluginSettingTab {
	plugin: AdoWikiConverterPlugin;

	constructor(app: App, plugin: AdoWikiConverterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		const settings = this.plugin.settings;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Attachments folder')
			.setDesc('Vault-relative folder for images. Do not start it with a dot: Obsidian hides dot-folders.')
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.attachmentsFolder)
					.setValue(settings.attachmentsFolder)
					.onChange(async (value) => {
						const trimmed = value.trim();
						settings.attachmentsFolder =
							trimmed === '' ? DEFAULT_SETTINGS.attachmentsFolder : normalizePath(trimmed);
						await this.plugin.saveSettings();
					}),
			);

		let pasteToggle: ToggleComponent | undefined;
		new Setting(containerEl)
			.setName('Handle paste and drop')
			.setDesc('Save pasted or dropped images to the attachments folder and insert a relative link.')
			.addToggle((toggle) => {
				pasteToggle = toggle;
				toggle.setValue(settings.handlePasteAndDrop).onChange(async (value) => {
					settings.handlePasteAndDrop = value;
					await this.plugin.saveSettings();
					updateWarning();
				});
			});

		// Shown only while Paste image rename would also act on the images this plugin saves.
		const warning = new Setting(containerEl)
			.setName('Paste image rename will also ask to rename images')
			.setDesc(PASTE_IMAGE_RENAME_WARNING)
			.addButton((button) =>
				button.setButtonText('Turn off paste and drop here').onClick(async () => {
					await this.plugin.turnOffPasteAndDrop();
					pasteToggle?.setValue(false);
					updateWarning();
				}),
			);
		warning.settingEl.addClass('ado-wiki-converter-warning');
		const updateWarning = (): void => {
			warning.settingEl.toggle(settings.handlePasteAndDrop && this.plugin.pasteImageRenameClash);
		};
		updateWarning();

		// Paste image rename's settings may have changed since load, so check again.
		void this.plugin.refreshPasteImageRenameClash().then(updateWarning);

		new Setting(containerEl)
			.setName('File name pattern')
			.setDesc('Name for pasted images. {note} is the note name and {n} is a number that goes up if the name is taken.')
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.fileNamePattern)
					.setValue(settings.fileNamePattern)
					.onChange(async (value) => {
						const trimmed = value.trim();
						settings.fileNamePattern = trimmed === '' ? DEFAULT_SETTINGS.fileNamePattern : trimmed;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName('Encode spaces as %20')
			.setDesc('Write spaces in link paths as %20. Wiki links with plain spaces do not render.')
			.addToggle((toggle) =>
				toggle.setValue(settings.encodeSpaces).onChange(async (value) => {
					settings.encodeSpaces = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName('Repair paths on existing Markdown links')
			.setDesc('When converting, also fix Markdown image links that have no folder, such as ![](image.png). Prepare for ADO fixes links to pages too.')
			.addToggle((toggle) =>
				toggle.setValue(settings.repairPaths).onChange(async (value) => {
					settings.repairPaths = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName('Convert callouts when preparing')
			.setDesc('Prepare turns callouts into quotes with an icon, as ADO cannot show callouts. A command turns them back.')
			.addToggle((toggle) =>
				toggle.setValue(settings.convertCallouts).onChange(async (value) => {
					settings.convertCallouts = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName('Image size style')
			.setDesc('How an image size is written in converted links.')
			.addDropdown((dropdown) =>
				dropdown
					.addOptions(IMAGE_SIZE_STYLE_LABELS)
					.setValue(settings.imageSizeStyle)
					.onChange(async (value) => {
						settings.imageSizeStyle = value as ImageSizeStyle;
						await this.plugin.saveSettings();
					}),
			);
	}
}
