import { describe, expect, it } from 'vitest';
import { buildPreview, countFixes, describeDone, summarise, type NoteChanges } from './preview';

const none: NoteChanges = { images: [], links: [], callouts: [], missing: [] };

const plan = {
	moves: [
		{ from: 'My folder/My page.md', to: 'My folder/My-page.md' },
		{ from: 'attachments/my shot.png', to: 'attachments/my-shot.png' },
		{ from: 'My folder', to: 'My-folder' },
	],
	createPages: ['My-folder.md'],
};
const notes = new Map<string, NoteChanges>([
	['B.md', { ...none, links: ['[[A]]'] }],
	['A.md', { ...none, links: ['[[B]]'] }],
	['Busy.md', { images: ['![[x.png]]'], links: ['[[A]]', '[[B]]'], callouts: ['[!note]'], missing: ['gone.png'] }],
	['My folder/My page.md', { ...none, images: ['![[my shot.png]]'] }],
	['Only-missing.md', { ...none, missing: ['a.png', 'b.png'] }],
]);
const broken = [
	{ notePath: 'Busy.md', link: '(Products/)', reason: 'folder' as const },
	{ notePath: 'A.md', link: '[[Gone]]', reason: 'missing' as const },
];

describe('buildPreview', () => {
	const preview = buildPreview(plan, notes, broken);

	it('lists pages with the most changes first, then by path', () => {
		expect(preview.pages.map((page) => [page.path, page.total])).toEqual([
			['Busy.md', 4],
			['My folder/My page.md', 2],
			['A.md', 1],
			['B.md', 1],
		]);
	});

	it('gives the new name of a renamed page, and keeps other renames apart', () => {
		expect(preview.pages.find((page) => page.path === 'My folder/My page.md')?.renamedTo).toBe('My-page.md');
		expect(preview.pages[0]).not.toHaveProperty('renamedTo');
		expect(preview.otherRenames.map((move) => move.from)).toEqual(['attachments/my shot.png', 'My folder']);
		expect(preview.createPages).toEqual(['My-folder.md']);
	});

	it('groups what to fix by page, most first, and says what to do', () => {
		expect(preview.fixes.map((page) => [page.path, page.items.map((item) => item.link)])).toEqual([
			['Busy.md', ['![[gone.png]]', '(Products/)']],
			['Only-missing.md', ['![[a.png]]', '![[b.png]]']],
			['A.md', ['[[Gone]]']],
		]);
		expect(preview.fixes[0]?.items[1]?.advice).toBe('This goes to a folder. Link to a page instead.');
		expect(countFixes(preview.fixes)).toBe(5);
	});

	it('has nothing when there is nothing to do', () => {
		const empty = buildPreview({ moves: [], createPages: [] }, new Map([['A.md', none]]), []);
		expect(empty).toEqual({ pages: [], otherRenames: [], createPages: [], fixes: [] });
		expect(summarise(empty)).toEqual([]);
	});

	it('sums up', () => {
		expect(summarise(preview)).toEqual([
			'1 page to rename',
			'2 folders and files to rename',
			'1 page to create',
			'2 image links to convert',
			'4 page links to convert',
			'1 callout to convert',
			'5 links for you to fix',
		]);
	});
});

describe('describeDone', () => {
	it('says what was done, leaving out what was not', () => {
		expect(describeDone({ renamed: 2, created: 1, linksFixed: 3, callouts: 1, notesChanged: 2 })).toEqual([
			'Renamed 2 pages, folders and files',
			'Created 1 page',
			'Updated 3 links',
			'Converted 1 callout',
			'Changed the text of 2 pages',
		]);
		expect(describeDone({ renamed: 0, created: 0, linksFixed: 0, callouts: 0, notesChanged: 0 })).toEqual([]);
	});
});
