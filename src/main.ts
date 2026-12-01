import { Editor, MarkdownView, Notice, Plugin, TFile } from 'obsidian';
import { convertEmbeds } from './core/convert';
import { describeResult, lineEdits } from './core/edits';
import { calloutsBackInNote, calloutsBackInVault, calloutsToAdoInNote } from './callouts';
import { PASTE_IMAGE_RENAME_WARNING, readPasteImageRenameClash } from './clash';
import { handleDrop, handleExplorerDrop, handlePaste } from './paste';
import { preparePage, prepareVault, switchToEditing } from './prepare';
import {
	AdoWikiConverterSettings,
	AdoWikiConverterSettingTab,
	mergeSettings,
} from './settings';

export default class AdoWikiConverterPlugin extends Plugin {
	settings!: AdoWikiConverterSettings;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new AdoWikiConverterSettingTab(this.app, this));

		this.addCommand({
			id: 'convert-image-links-current-note',
			name: 'Convert image links in current note',
			// Available in reading view as well as editing mode. The editor behind a note in reading
			// view does not show changes, so the note is switched to editing mode first.
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) void this.convertInView(view);
				return true;
			},
		});

		this.addCommand({
			id: 'prepare-page-for-ado',
			name: 'Prepare page for ADO',
			// Renames the note (and the folders above it) so ADO can load it, and converts its image
			// and page links. Asks before changing anything.
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) void preparePage(this.app, this.settings, view);
				return true;
			},
		});

		this.addCommand({
			id: 'prepare-vault-for-ado',
			name: 'Prepare vault for ADO',
			// The same for every note, folder and linked image in the vault. Shows a preview first.
			callback: () => void prepareVault(this.app, this.settings),
		});

		this.addCommand({
			id: 'callouts-to-ado-current-note',
			name: 'Convert callouts to ADO in current note',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) void calloutsToAdoInNote(this.app, view);
				return true;
			},
		});

		this.addCommand({
			id: 'callouts-to-obsidian-current-note',
			name: 'Convert callouts back to Obsidian in current note',
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) void calloutsBackInNote(this.app, view);
				return true;
			},
		});

		this.addCommand({
			id: 'callouts-to-obsidian-vault',
			name: 'Convert callouts back to Obsidian in vault',
			callback: () => void calloutsBackInVault(this.app),
		});

		this.registerEvent(
			this.app.workspace.on('editor-paste', (evt, editor, info) =>
				handlePaste(this.app, this.settings, evt, editor, info.file),
			),
		);

		this.registerEvent(
			this.app.workspace.on('editor-drop', (evt, editor, info) =>
				handleDrop(this.app, this.settings, evt, editor, info.file),
			),
		);

		// Drags from Obsidian's file explorer never reach `editor-drop`: Obsidian inserts `![[...]]`
		// itself. So catch those drops first, in the capture phase, in the main window and in any
		// pop-out window.
		const onExplorerDrop = (evt: DragEvent) => handleExplorerDrop(this.app, this.settings, evt);
		this.registerDomEvent(document, 'drop', onExplorerDrop, { capture: true });
		this.registerEvent(
			this.app.workspace.on('window-open', (win) =>
				this.registerDomEvent(win.doc, 'drop', onExplorerDrop, { capture: true }),
			),
		);

		// Config files are read once the vault has loaded, so start-up is not slowed down.
		this.app.workspace.onLayoutReady(() => void this.warnIfPasteImageRenameClashes());
	}

	/**
	 * Whether Paste Image Rename was enabled with "Handle all attachments" on when last checked.
	 * Checked on load and each time the settings tab opens.
	 */
	pasteImageRenameClash = false;

	/** Re-reads Paste Image Rename's config and stores the answer. */
	async refreshPasteImageRenameClash(): Promise<void> {
		this.pasteImageRenameClash = await readPasteImageRenameClash(this.app);
	}

	/** The user's choice from the warning: leave paste and drop to the other plugin. */
	async turnOffPasteAndDrop() {
		this.settings.handlePasteAndDrop = false;
		await this.saveSettings();
	}

	private async warnIfPasteImageRenameClashes() {
		await this.refreshPasteImageRenameClash();
		if (!this.pasteImageRenameClash || !this.settings.handlePasteAndDrop) return;

		// Stays until clicked. Shown on each start-up until one of the two choices is made.
		const notice = new Notice(
			createFragment((el) => {
				el.createDiv({ text: PASTE_IMAGE_RENAME_WARNING });
				const button = el.createEl('button', { text: 'Turn off paste and drop here' });
				button.addEventListener('click', () => {
					void this.turnOffPasteAndDrop().then(() => notice.hide());
				});
			}),
			0,
		);
	}

	private async convertInView(view: MarkdownView) {
		await switchToEditing(view);
		if (view.file) this.convertNote(view.editor, view.file);
	}

	private convertNote(editor: Editor, file: TFile) {
		const before = editor.getValue();
		const result = convertEmbeds(
			before,
			(linkpath) => this.app.metadataCache.getFirstLinkpathDest(linkpath, file.path)?.path ?? null,
			{
				notePath: file.path,
				encodeSpaces: this.settings.encodeSpaces,
				repairPaths: this.settings.repairPaths,
				imageSizeStyle: this.settings.imageSizeStyle,
			},
		);

		if (result.text !== before) {
			// One transaction, so a single undo reverts the whole conversion. Only the lines that
			// changed are touched, which keeps the cursor and scroll position where they were.
			const edits = lineEdits(before, result.text);
			editor.transaction({
				changes: edits
					? edits.map((edit) => ({
							from: { line: edit.line, ch: 0 },
							to: { line: edit.line, ch: edit.oldText.length },
							text: edit.newText,
						}))
					: [{ from: { line: 0, ch: 0 }, to: editor.offsetToPos(before.length), text: result.text }],
			});
		}

		new Notice(describeResult(result));
	}

	async loadSettings() {
		this.settings = mergeSettings(await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
