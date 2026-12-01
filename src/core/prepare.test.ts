import { describe, expect, it } from 'vitest';
import {
	adoName,
	movedPath,
	planPrepare,
	planVaultPrepare,
	retargetLinks,
	updateOrder,
	type Move,
} from './prepare';

/** A vault as a set of file and folder paths. */
function vault(...paths: string[]): (path: string) => boolean {
	const all = new Set<string>();
	for (const path of paths) {
		const parts = path.split('/');
		for (let i = 1; i <= parts.length; i++) all.add(parts.slice(0, i).join('/'));
	}
	return (path) => all.has(path);
}

describe('adoName', () => {
	it('turns spaces into hyphens and keeps case', () => {
		expect(adoName('Any text')).toBe('Any-text');
		expect(adoName('here is a page')).toBe('here-is-a-page');
		expect(adoName('Setup Guide')).toBe('Setup-Guide');
	});
	it('leaves an ADO-safe name alone', () => {
		expect(adoName('Test-Plan')).toBe('Test-Plan');
		expect(adoName('FAQ:0525')).toBe('FAQ:0525');
	});
	it('removes characters ADO does not allow and tidies hyphens and dots', () => {
		expect(adoName('C# notes')).toBe('C-notes');
		expect(adoName('A - B')).toBe('A-B');
		expect(adoName('  .hidden name. ')).toBe('hidden-name');
		expect(adoName('tabs\tand  spaces')).toBe('tabs-and-spaces');
	});
	it('never gives an empty name', () => {
		expect(adoName('#')).toBe('page');
		expect(adoName(' ')).toBe('page');
	});
});

describe('planPrepare', () => {
	it('does nothing for a note that is already fine, with pages next to its folders', () => {
		const exists = vault('Guides.md', 'Guides/Setup.md');
		expect(planPrepare('Guides/Setup.md', exists)).toEqual({ moves: [], createPages: [], clashes: [] });
	});

	it('renames a note with spaces', () => {
		const exists = vault('Any text.md');
		expect(planPrepare('Any text.md', exists).moves).toEqual([{ from: 'Any text.md', to: 'Any-text.md' }]);
	});

	it('renames the sub-page folder with its page', () => {
		const exists = vault('My Page.md', 'My Page/Child.md');
		expect(planPrepare('My Page.md', exists).moves).toEqual([
			{ from: 'My Page.md', to: 'My-Page.md' },
			{ from: 'My Page', to: 'My-Page' },
		]);
	});

	it('renames folders above the note, deepest first, each with its page', () => {
		const exists = vault('Top Level.md', 'Top Level/Mid Level.md', 'Top Level/Mid Level/new page.md');
		expect(planPrepare('Top Level/Mid Level/new page.md', exists).moves).toEqual([
			{ from: 'Top Level/Mid Level/new page.md', to: 'Top Level/Mid Level/new-page.md' },
			{ from: 'Top Level/Mid Level.md', to: 'Top Level/Mid-Level.md' },
			{ from: 'Top Level/Mid Level', to: 'Top Level/Mid-Level' },
			{ from: 'Top Level.md', to: 'Top-Level.md' },
			{ from: 'Top Level', to: 'Top-Level' },
		]);
	});

	it('creates missing pages next to folders above the note, at their final paths (#614 tree)', () => {
		// The acceptance-test tree: Acceptance-Test.md exists, Folder-One.md and Deep-Page.md did not.
		const exists = vault('Acceptance-Test.md', 'Acceptance-Test/Folder-One/Deep-Page/new page.md');
		const plan = planPrepare('Acceptance-Test/Folder-One/Deep-Page/new page.md', exists);
		expect(plan.moves).toEqual([
			{ from: 'Acceptance-Test/Folder-One/Deep-Page/new page.md', to: 'Acceptance-Test/Folder-One/Deep-Page/new-page.md' },
		]);
		expect(plan.createPages).toEqual(['Acceptance-Test/Folder-One.md', 'Acceptance-Test/Folder-One/Deep-Page.md']);
		expect(plan.clashes).toEqual([]);
	});

	it('creates a missing page for a renamed folder at its new name', () => {
		const exists = vault('My Folder/note.md');
		expect(planPrepare('My Folder/note.md', exists)).toEqual({
			moves: [{ from: 'My Folder', to: 'My-Folder' }],
			createPages: ['My-Folder.md'],
			clashes: [],
		});
	});

	it('reports a clash when the new name already exists', () => {
		const exists = vault('Any text.md', 'Any-text.md');
		expect(planPrepare('Any text.md', exists).clashes).toEqual(['Any-text.md']);
	});

	it('works for a note at the vault root with no folders', () => {
		expect(planPrepare('Home.md', vault('Home.md'))).toEqual({ moves: [], createPages: [], clashes: [] });
	});
});

describe('planPrepare: attachments (#698)', () => {
	it('renames an image with spaces in the same folder, keeping the extension', () => {
		const exists = vault('Home.md', 'attachments/mlp drone logo.png');
		expect(planPrepare('Home.md', exists, ['attachments/mlp drone logo.png'])).toEqual({
			moves: [{ from: 'attachments/mlp drone logo.png', to: 'attachments/mlp-drone-logo.png' }],
			createPages: [],
			clashes: [],
		});
	});

	it('leaves alone attachments that are already fine, and linked notes', () => {
		const exists = vault('Home.md', 'attachments/Home-1.png', 'Other note.md');
		expect(planPrepare('Home.md', exists, ['attachments/Home-1.png', 'Other note.md']).moves).toEqual([]);
	});

	it('handles a file with no extension and keeps the case of the extension', () => {
		const exists = vault('Home.md', 'files/read me', 'files/My Shot.PNG');
		expect(planPrepare('Home.md', exists, ['files/read me', 'files/My Shot.PNG']).moves).toEqual([
			{ from: 'files/read me', to: 'files/read-me' },
			{ from: 'files/My Shot.PNG', to: 'files/My-Shot.PNG' },
		]);
	});

	it('renames attachments before the note and its folders', () => {
		const exists = vault('My Page.md', 'My Page/a b.png');
		expect(planPrepare('My Page.md', exists, ['My Page/a b.png']).moves).toEqual([
			{ from: 'My Page/a b.png', to: 'My Page/a-b.png' },
			{ from: 'My Page.md', to: 'My-Page.md' },
			{ from: 'My Page', to: 'My-Page' },
		]);
	});

	it('reports a clash with an existing file, or between two attachments', () => {
		const taken = vault('Home.md', 'attachments/a b.png', 'attachments/a-b.png');
		expect(planPrepare('Home.md', taken, ['attachments/a b.png']).clashes).toEqual(['attachments/a-b.png']);
		const twins = vault('Home.md', 'attachments/a b.png', 'attachments/a  b.png');
		expect(planPrepare('Home.md', twins, ['attachments/a b.png', 'attachments/a  b.png']).clashes).toEqual([
			'attachments/a-b.png',
		]);
	});

	it('lists each attachment once even if linked twice', () => {
		const exists = vault('Home.md', 'attachments/a b.png');
		expect(planPrepare('Home.md', exists, ['attachments/a b.png', 'attachments/a b.png']).moves).toHaveLength(1);
	});
});

describe('movedPath', () => {
	const moves: Move[] = [
		{ from: 'A B/C D/x y.md', to: 'A B/C D/x-y.md' },
		{ from: 'A B/C D', to: 'A B/C-D' },
		{ from: 'A B', to: 'A-B' },
	];
	it('follows every move in order', () => {
		expect(movedPath('A B/C D/x y.md', moves)).toBe('A-B/C-D/x-y.md');
		expect(movedPath('A B/C D/other.md', moves)).toBe('A-B/C-D/other.md');
		expect(movedPath('A B/C D.md', moves)).toBe('A-B/C D.md');
	});
	it('does not match a folder that only starts with the same letters', () => {
		expect(movedPath('A Bee/x.md', moves)).toBe('A Bee/x.md');
		expect(movedPath('Elsewhere.md', moves)).toBe('Elsewhere.md');
	});
});

describe('updateOrder', () => {
	it('renames the matching line and keeps the rest', () => {
		expect(updateOrder('Home\r\nAny text\r\nDesign\r\n', 'Any text', 'Any-text')).toBe('Home\r\nAny-text\r\nDesign\r\n');
	});
	it('only matches whole lines', () => {
		expect(updateOrder('Any text two\nAny text', 'Any text', 'Any-text')).toBe('Any text two\nAny-text');
	});
});

describe('retargetLinks', () => {
	const moved = new Map([
		['Guides/Any text.md', 'Guides/Any-text.md'],
		['Guides/Any text/Child.md', 'Guides/Any-text/Child.md'],
	]);
	const files = new Set(['Guides/Any-text.md', 'Guides/Any-text/Child.md', 'Home.md', 'attachments/a b.png']);
	const resolve = (linkpath: string): string | null => {
		if (files.has(linkpath)) return linkpath;
		const byName = [...files].find((path) => path.endsWith('/' + linkpath) || path === linkpath);
		return byName ?? null;
	};
	const base = { moved, resolve, encodeSpaces: true };

	it('fixes a link still written for the old location', () => {
		const result = retargetLinks('See [Any](./Guides/Any%20text.md).', {
			...base,
			oldNotePath: 'Home.md',
			newNotePath: 'Home.md',
		});
		expect(result).toEqual({ text: 'See [Any](./Guides/Any-text.md).', retargeted: 1 });
	});

	it('brings a link Obsidian rewrote as a shortest path into our relative format', () => {
		const result = retargetLinks('[Any](Any-text.md) and [Child](Guides/Any-text/Child.md)', {
			...base,
			oldNotePath: 'Home.md',
			newNotePath: 'Home.md',
		});
		expect(result.text).toBe('[Any](./Guides/Any-text.md) and [Child](./Guides/Any-text/Child.md)');
		expect(result.retargeted).toBe(2);
	});

	it('fixes links from a note that moved itself', () => {
		const result = retargetLinks('[Up](../Any%20text.md) [Home](../../Home.md)', {
			...base,
			oldNotePath: 'Guides/Any text/Child.md',
			newNotePath: 'Guides/Any-text/Child.md',
		});
		// The link to Home did not change: depth is the same and Home did not move.
		expect(result).toEqual({ text: '[Up](../Any-text.md) [Home](../../Home.md)', retargeted: 1 });
	});

	it('keeps a heading anchor, a title and the ! of an image', () => {
		const result = retargetLinks('[A](./Guides/Any%20text.md#Setup "Title") ![x](./Guides/Any%20text.md)', {
			...base,
			oldNotePath: 'Home.md',
			newNotePath: 'Home.md',
		});
		expect(result.text).toBe('[A](./Guides/Any-text.md#Setup "Title") ![x](./Guides/Any-text.md)');
	});

	it('leaves alone links to files that did not move, web links, wikilinks and code', () => {
		const text = [
			'![](./attachments/a%20b.png) [web](https://x.y/Any text.md) [[Any text]]',
			'`[code](./Guides/Any%20text.md)`',
			'```',
			'[fenced](./Guides/Any%20text.md)',
			'```',
		].join('\n');
		expect(retargetLinks(text, { ...base, oldNotePath: 'Home.md', newNotePath: 'Home.md' })).toEqual({
			text,
			retargeted: 0,
		});
	});

	it('fixes image links to a renamed image, keeping the Obsidian size in the alt text (#698)', () => {
		const images = new Map([['attachments/mlp drone logo.png', 'attachments/mlp-drone-logo.png']]);
		const result = retargetLinks('![Alt text|300](../../attachments/mlp%20drone%20logo.png)', {
			moved: images,
			resolve: () => null,
			encodeSpaces: true,
			oldNotePath: 'A/B/note.md',
			newNotePath: 'A/B/note.md',
		});
		expect(result).toEqual({ text: '![Alt text|300](../../attachments/mlp-drone-logo.png)', retargeted: 1 });
	});

	it('changes nothing on a second run', () => {
		const once = retargetLinks('[Any](./Guides/Any%20text.md)', { ...base, oldNotePath: 'Home.md', newNotePath: 'Home.md' });
		const twice = retargetLinks(once.text, { ...base, oldNotePath: 'Home.md', newNotePath: 'Home.md' });
		expect(twice).toEqual({ text: once.text, retargeted: 0 });
	});
});

describe('planVaultPrepare (#699)', () => {
	// A messy vault: spaces in notes, folders and an image; one folder with no page; images only in attachments.
	const files = [
		'Home.md',
		'My Guides.md',
		'My Guides/Set Up.md',
		'My Guides/Network Notes/VLAN plan.md',
		'Clean/Fine.md',
		'attachments/my shot.png',
		'attachments/unused shot.png',
		'attachments/Home-1.png',
		'.trash/old note.md',
		'.hidden notes/a b.md',
	];
	const folders = ['My Guides', 'My Guides/Network Notes', 'Clean', 'attachments', '.trash', '.hidden notes'];
	const linked = ['attachments/my shot.png', 'attachments/Home-1.png', 'My Guides/Set Up.md'];

	it('renames every unsafe note, folder and linked image once, deepest first', () => {
		expect(planVaultPrepare(files, folders, linked).moves).toEqual([
			{ from: 'My Guides/Network Notes/VLAN plan.md', to: 'My Guides/Network Notes/VLAN-plan.md' },
			{ from: 'My Guides/Set Up.md', to: 'My Guides/Set-Up.md' },
			{ from: 'attachments/my shot.png', to: 'attachments/my-shot.png' },
			{ from: 'My Guides/Network Notes', to: 'My Guides/Network-Notes' },
			{ from: 'My Guides.md', to: 'My-Guides.md' },
			{ from: 'My Guides', to: 'My-Guides' },
		]);
	});

	it('creates pages only next to folders that hold notes and have none, at their final names', () => {
		expect(planVaultPrepare(files, folders, linked).createPages).toEqual([
			'Clean.md',
			'My-Guides/Network-Notes.md',
		]);
	});

	it('leaves alone unlinked images, dot-folders and anything already fine', () => {
		const plan = planVaultPrepare(files, folders, linked);
		const from = plan.moves.map((move) => move.from);
		expect(from).not.toContain('attachments/unused shot.png');
		expect(from.some((path) => path.startsWith('.'))).toBe(false);
		expect(plan.createPages).not.toContain('attachments.md');
		expect(plan.clashes).toEqual([]);
	});

	it('each move still finds its file when the moves run in order', () => {
		const plan = planVaultPrepare(files, folders, linked);
		expect(movedPath('My Guides/Network Notes/VLAN plan.md', plan.moves)).toBe('My-Guides/Network-Notes/VLAN-plan.md');
		expect(movedPath('My Guides/Set Up.md', plan.moves)).toBe('My-Guides/Set-Up.md');
	});

	it('reports clashes with existing files and between renames', () => {
		expect(planVaultPrepare(['A b.md', 'A-b.md'], [], []).clashes).toEqual(['A-b.md']);
		expect(planVaultPrepare(['x/a b.md', 'x/a  b.md'], ['x'], []).clashes).toEqual(['x/a-b.md']);
	});

	it('does nothing for a vault that is already fine', () => {
		expect(planVaultPrepare(['Home.md', 'Guides.md', 'Guides/Setup.md'], ['Guides'], [])).toEqual({
			moves: [],
			createPages: [],
			clashes: [],
		});
	});
});
