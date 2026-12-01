// Obsidian layer for the callout commands.

import { App, MarkdownView, Notice, TFile } from 'obsidian';
import { calloutsToAdo, calloutsToObsidian, type CalloutResult } from './core/callouts';
import { countOf } from './core/preview';
import { editNote, editorFor, switchToEditing } from './prepare';
import { ConfirmCalloutsModal } from './prompts';

async function convertInNote(
	app: App,
	view: MarkdownView,
	convert: (text: string) => CalloutResult,
	done: string,
	nothing: string,
): Promise<void> {
	if (!view.file) return;
	await switchToEditing(view);
	const changed = await editNote(app, view, view.file, (text) => {
		const result = convert(text);
		return { text: result.text, changed: result.callouts.length };
	});
	new Notice(changed === 0 ? nothing : `${done} ${countOf(changed, 'callout', 'callouts')}.`);
}

/** Turns the callouts in the open note into quotes Azure DevOps can show. */
export function calloutsToAdoInNote(app: App, view: MarkdownView): Promise<void> {
	return convertInNote(app, view, calloutsToAdo, 'Converted', 'No callouts to convert in this note.');
}

/** Turns the quotes the plugin wrote in the open note back into callouts. */
export function calloutsBackInNote(app: App, view: MarkdownView): Promise<void> {
	return convertInNote(app, view, calloutsToObsidian, 'Converted back', 'No callouts to convert back in this note.');
}

/** The same for every note, after showing which. */
export async function calloutsBackInVault(app: App): Promise<void> {
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	const pages: { file: TFile; path: string; callouts: string[] }[] = [];
	for (const file of app.vault.getMarkdownFiles()) {
		// Not the editor behind a note in reading view: it does not see changes made to the file.
		const text = editorFor(view, file)?.getValue() ?? (await app.vault.cachedRead(file));
		const { callouts } = calloutsToObsidian(text);
		if (callouts.length > 0) pages.push({ file, path: file.path, callouts });
	}
	if (pages.length === 0) {
		new Notice('No callouts to convert back in this vault.');
		return;
	}
	pages.sort((a, b) => b.callouts.length - a.callouts.length || (a.path < b.path ? -1 : 1));

	const run = async (): Promise<void> => {
		let total = 0;
		for (const { file } of pages) {
			total += await editNote(app, view, file, (text) => {
				const result = calloutsToObsidian(text);
				return { text: result.text, changed: result.callouts.length };
			});
		}
		new Notice(`Converted back ${countOf(total, 'callout', 'callouts')} in ${countOf(pages.length, 'page', 'pages')}.`);
	};
	new ConfirmCalloutsModal(app, pages, () => {
		run().catch((error: unknown) => {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(`Converting callouts stopped part way: ${message}`);
		});
	}).open();
}
