// The prompts Prepare and "Convert callouts back" show. Plain words, grouped by page: they assume the
// user does not know what will happen or what to do next.

import { App, Modal, Setting } from 'obsidian';
import { countFixes, countOf, summarise, type PageFixes, type PagePreview, type Preview } from './core/preview';

/** Pages are listed open when there are this many or fewer. */
const OPEN_PAGES = 3;

function list(el: HTMLElement, items: readonly string[]): void {
	const ul = el.createEl('ul');
	for (const item of items) ul.createEl('li', { text: item });
}

function codeList(el: HTMLElement, heading: string, items: readonly string[]): void {
	if (items.length === 0) return;
	el.createDiv({ cls: 'ado-wiki-converter-group', text: `${heading} (${items.length})` });
	const ul = el.createEl('ul');
	for (const item of items) ul.createEl('li').createEl('code', { text: item });
}

function section(el: HTMLElement, heading: string, explanation: string): HTMLElement {
	const div = el.createDiv({ cls: 'ado-wiki-converter-section' });
	div.createEl('h3', { text: heading });
	div.createEl('p', { cls: 'setting-item-description', text: explanation });
	return div;
}

/** One page that folds open, with a count on the right. */
function fold(el: HTMLElement, path: string, count: string, open: boolean): HTMLElement {
	const details = el.createEl('details', { cls: 'ado-wiki-converter-page' });
	details.open = open;
	const summary = details.createEl('summary');
	summary.createSpan({ cls: 'ado-wiki-converter-path', text: path });
	summary.createSpan({ cls: 'ado-wiki-converter-count', text: count });
	return details.createDiv();
}

function showPage(el: HTMLElement, page: PagePreview, open: boolean): void {
	const body = fold(el, page.path, countOf(page.total, 'change', 'changes'), open);
	if (page.renamedTo !== undefined) {
		body.createDiv({ cls: 'ado-wiki-converter-group', text: 'Rename' });
		const item = body.createEl('ul').createEl('li');
		item.appendText('New name: ');
		item.createEl('code', { text: page.renamedTo });
	}
	codeList(body, 'Image and file links', page.images);
	codeList(body, 'Page links', page.links);
	codeList(body, 'Callouts', page.callouts);
}

function showFixes(el: HTMLElement, fixes: readonly PageFixes[], explanation: string): void {
	if (fixes.length === 0) return;
	const div = section(el, `Links for you to fix (${countFixes(fixes)})`, explanation);
	for (const page of fixes) {
		const body = fold(div, page.path, countOf(page.items.length, 'link', 'links'), fixes.length <= OPEN_PAGES);
		const ul = body.createEl('ul');
		for (const { link, advice } of page.items) {
			const item = ul.createEl('li');
			item.createEl('code', { text: link });
			item.createDiv({ cls: 'setting-item-description', text: advice });
		}
	}
}

function showWarnings(el: HTMLElement, warnings: readonly string[]): void {
	if (warnings.length === 0) return;
	list(section(el, `Worth checking (${warnings.length})`, 'These do not stop your pages working.'), warnings);
}

/** Shows what Prepare will do, and waits for the user to confirm. Renames cannot be undone with Ctrl+Z. */
export class ConfirmPrepareModal extends Modal {
	constructor(
		app: App,
		private readonly title: string,
		private readonly preview: Preview,
		private readonly warnings: readonly string[],
		private readonly onConfirm: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl, modalEl, preview } = this;
		modalEl.addClass('ado-wiki-converter-modal');
		titleEl.setText(this.title);
		contentEl.createEl('p', {
			text: 'This is what will change so that your Azure DevOps wiki can show your notes. Nothing changes until you select Prepare.',
		});
		const totals = contentEl.createDiv({ cls: 'ado-wiki-converter-totals' });
		for (const total of summarise(preview)) totals.createSpan({ text: total });

		if (preview.otherRenames.length > 0 || preview.pages.some((page) => page.renamedTo !== undefined)) {
			contentEl.createDiv({
				cls: 'ado-wiki-converter-note',
				text: 'Commit your work to Git first. Renames cannot be undone with Ctrl+Z.',
			});
		}

		// Long lists scroll, so the buttons stay in view.
		const body = contentEl.createDiv({ cls: 'ado-wiki-converter-preview' });
		if (preview.pages.length > 0) {
			const div = section(
				body,
				`Changes by page (${preview.pages.length})`,
				'Most changes first. Select a page to see what will change on it.',
			);
			for (const page of preview.pages) showPage(div, page, preview.pages.length <= OPEN_PAGES);
		}
		if (preview.otherRenames.length > 0) {
			const div = section(
				body,
				`Folders and files to rename (${preview.otherRenames.length})`,
				'Names cannot have spaces in Azure DevOps. Links to them are updated.',
			);
			list(div, preview.otherRenames.map((move) => `${move.from} → ${move.to}`));
		}
		if (preview.createPages.length > 0) {
			const div = section(
				body,
				`Pages to create (${preview.createPages.length})`,
				'Azure DevOps shows a folder as blank unless it has a page of the same name. Each new page lists the pages in its folder.',
			);
			list(div, preview.createPages);
		}
		showFixes(body, preview.fixes, 'Prepare leaves these as they are. You can still prepare now and fix them afterwards.');
		showWarnings(body, this.warnings);

		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) =>
				button
					.setButtonText('Prepare')
					.setCta()
					.onClick(() => {
						this.close();
						this.onConfirm();
					}),
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Says how things stand after Prepare: what was done, what is left to fix and what to do next. */
export class ResultModal extends Modal {
	constructor(
		app: App,
		private readonly done: readonly string[],
		private readonly fixes: readonly PageFixes[],
		private readonly warnings: readonly string[],
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl, modalEl, done, fixes } = this;
		modalEl.addClass('ado-wiki-converter-modal');
		const ready = fixes.length === 0;
		titleEl.setText(ready ? 'Ready for ADO' : 'Not ready for ADO yet');
		const body = contentEl.createDiv({ cls: 'ado-wiki-converter-preview' });
		if (done.length > 0) list(section(body, 'What was done', 'Your notes have been changed as follows.'), done);
		showFixes(body, fixes, 'These links will not work in Azure DevOps. Open each page and correct them.');
		showWarnings(body, this.warnings);
		contentEl.createDiv({
			cls: 'ado-wiki-converter-note',
			text: ready
				? 'Next: check your notes, then commit and push them to Git to update your wiki.'
				: 'Next: fix the links above, then run Prepare again.',
		});
		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText('Close')
				.setCta()
				.onClick(() => this.close()),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Lists the callouts to convert back, by page, and waits for the user to confirm. */
export class ConfirmCalloutsModal extends Modal {
	constructor(
		app: App,
		private readonly pages: readonly { path: string; callouts: readonly string[] }[],
		private readonly onConfirm: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl, modalEl, pages } = this;
		modalEl.addClass('ado-wiki-converter-modal');
		titleEl.setText('Convert callouts back to Obsidian');
		contentEl.createEl('p', {
			text: 'These quotes become Obsidian callouts again. Azure DevOps cannot show callouts, so run Prepare before you next update your wiki.',
		});
		const body = contentEl.createDiv({ cls: 'ado-wiki-converter-preview' });
		const div = section(body, `Changes by page (${pages.length})`, 'Most changes first.');
		for (const page of pages) {
			const count = countOf(page.callouts.length, 'callout', 'callouts');
			codeList(fold(div, page.path, count, pages.length <= OPEN_PAGES), 'Callouts', page.callouts);
		}
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) =>
				button
					.setButtonText('Convert')
					.setCta()
					.onClick(() => {
						this.close();
						this.onConfirm();
					}),
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
