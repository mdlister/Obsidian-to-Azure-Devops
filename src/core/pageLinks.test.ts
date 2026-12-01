import { describe, expect, it } from 'vitest';
import { linkSettingWarnings } from './appConfig';
import { convertEmbeds, createVaultIndex, type ConvertOptions } from './convert';
import { replaceLinks } from './markdown';
import { adoAnchor, findHeading } from './paths';
import { describeEmptyLanding, landingPage, overviewPairs, restoreLabels, retargetLinks } from './prepare';

const FILES = [
	'Home.md',
	'Products.md',
	'Products/Intune.md',
	'Products/Test-Env.md',
	'Products/Access.md',
	'Products/Intune/Autopilot.md',
	'Products/My note.md',
	'Products/v1.2 notes.md',
	'Products/a (1).md',
	'Services/Board.canvas',
	'attachments/shot.png',
	'attachments/doc.pdf',
];
const FOLDERS = ['Products', 'Products/Intune', 'Services', 'attachments'];

/** Stands in for Obsidian's resolver: ignores letter case, finds a note by name or the end of its path. */
function resolver(link: string): string | null {
	const wanted = link.toLowerCase();
	const matches = (path: string, name: string): boolean => path === name || path.endsWith('/' + name);
	return (
		FILES.find((f) => f.toLowerCase() === wanted) ??
		FILES.find((f) => matches(f.toLowerCase(), wanted) || matches(f.toLowerCase(), wanted + '.md')) ??
		null
	);
}

const vault = createVaultIndex(FILES, FOLDERS);

function run(text: string, options: Partial<ConvertOptions> = {}) {
	return convertEmbeds(text, resolver, { notePath: 'Home.md', vault, ...options });
}

function unchanged(text: string, options: Partial<ConvertOptions> = {}) {
	const result = run(text, options);
	expect(result.text).toBe(text);
	expect(result.converted + result.repaired).toBe(0);
	expect(result.broken).toEqual([]);
}

describe('page links: converting [[wikilinks]]', () => {
	it.each([
		['[[Intune]]', '[Intune](./Products/Intune.md)'],
		['[[Intune|Microsoft Intune]]', '[Microsoft Intune](./Products/Intune.md)'],
		['[[Products/Intune|Microsoft Intune]]', '[Microsoft Intune](./Products/Intune.md)'],
		['[[Intune#Set up]]', '[Intune > Set up](./Products/Intune.md#set-up)'],
		['[[Intune#Set up|How to]]', '[How to](./Products/Intune.md#set-up)'],
		['[[Intune#One#Two]]', '[Intune > One > Two](./Products/Intune.md#two)'],
		['[[#Set up]]', '[Set up](#set-up)'],
		['[[Intune#^abc1]]', '[Intune > ^abc1](./Products/Intune.md#^abc1)'],
		['[[Intune.md]]', '[Intune](./Products/Intune.md)'],
		['[[Intune|]]', '[Intune](./Products/Intune.md)'],
		['[[my NOTE]]', '[my NOTE](./Products/My%20note.md)'],
		['[[v1.2 notes]]', '[v1.2 notes](./Products/v1.2%20notes.md)'],
		['[[doc.pdf]]', '[doc.pdf](./attachments/doc.pdf)'],
		['[[a (1)]]', '[a (1)](./Products/a%20%281%29.md)'],
		['| [[Intune\\|In a table]] |', '| [In a table](./Products/Intune.md) |'],
	])('%s -> %s', (input, expected) => {
		const result = run(input);
		expect(result.text).toBe(expected);
		expect(result.converted).toBe(1);
		expect(result.broken).toEqual([]);
	});

	it('works out the path from the note', () => {
		expect(run('[[Home]] [[Autopilot]]', { notePath: 'Products/Access.md' }).text).toBe(
			'[Home](../Home.md) [Autopilot](./Intune/Autopilot.md)',
		);
	});

	it.each(['[[_TOC_]]', '[[_TOSP_]]'])('leaves %s alone', (tag) => unchanged(tag));

	it('leaves code, escaped links, mermaid shapes and shell tests alone', () => {
		unchanged('`[[Intune]]`');
		unchanged('```\n[[Intune]]\n```');
		unchanged('\\[[Intune]]');
		unchanged('::: mermaid\ngraph TD;\nA[[Intune]] --> B;\n:::');
		unchanged('1. Run:\n\n    ```bash\n    if [[ -f x ]]; then [int](y); fi\n    ```');
		unchanged('> ```powershell\n> [string](Get-Thing)\n> ```');
		unchanged('- ```bash\n  [[ -f x ]]\n  ```');
	});

	it('does not let a ::: block that is never closed hide the rest of the note', () => {
		expect(run('::: mermaid\n[[Intune]]').converted).toBe(1);
	});

	it('leaves links in properties alone, as Obsidian only follows [[links]] there', () => {
		const text = '---\nrelated: "[[Intune]]"\nup: "[x](gone.md)"\n---\n';
		const result = run(text + '[[Intune]]');
		expect(result.text).toBe(text + '[Intune](./Products/Intune.md)');
		expect(result.broken).toEqual([]);
	});

	it('leaves page links alone when the vault is not given, as in Convert current note', () => {
		unchanged('[[Intune]] [x](Products/) [y](Test-Env.md) [[gone]]', { vault: undefined });
	});

	it('leaves a link that resolves to nothing, and reports it', () => {
		const result = run('[[Gone|x]] ![[Gone note]] ![[Gone note#Heading]]');
		expect(result.text).toBe('[[Gone|x]] ![[Gone note]] ![[Gone note#Heading]]');
		expect(result.broken).toEqual([
			{ link: '[[Gone|x]]', reason: 'missing' },
			{ link: '![[Gone note]]', reason: 'missing' },
			{ link: '![[Gone note#Heading]]', reason: 'missing' },
		]);
	});

	it('reports a link to a folder', () => {
		expect(run('[[Products/]]').broken).toEqual([{ link: '[[Products/]]', reason: 'folder' }]);
		expect(run('[[Services]]').broken).toEqual([{ link: '[[Services]]', reason: 'folder' }]);
	});
});

describe('page links: repairing Markdown links', () => {
	const nested = { notePath: 'Products/Access.md' };

	it.each([
		['a shortest-path link', '[x](Test-Env.md)', 'Home.md', '[x](./Products/Test-Env.md)'],
		['a vault-root path from a nested note', '[x](Products/Intune.md)', 'Products/Access.md', '[x](./Intune.md)'],
		['letter case in the file name', '[x](./intune.md)', 'Products/Access.md', '[x](./Intune.md)'],
		['letter case in a folder', '[x](./products/Intune.md)', 'Home.md', '[x](./Products/Intune.md)'],
		['a missing .md', '[x](./Products/Intune)', 'Home.md', '[x](./Products/Intune.md)'],
		['a link from the wiki root', '[x](/Products/Intune.md)', 'Products/Access.md', '[x](./Intune.md)'],
		['raw spaces', '[x](./Products/My note.md)', 'Home.md', '[x](./Products/My%20note.md)'],
		['backslashes', '[x](.\\Products\\Intune.md)', 'Home.md', '[x](./Products/Intune.md)'],
		['pointed brackets', '[x](<Products/My note.md>)', 'Home.md', '[x](./Products/My%20note.md)'],
		['raw round brackets', '[x](./Products/a (1).md)', 'Home.md', '[x](./Products/a%20%281%29.md)'],
		['a heading and a title, kept', '[x](Test-Env.md#set-up "T")', 'Home.md', '[x](./Products/Test-Env.md#set-up "T")'],
		['a heading in Obsidian\'s form', '[x](./Products/Intune.md#Set%20up)', 'Home.md', '[x](./Products/Intune.md#set-up)'],
		['a heading with raw spaces', '[x](Test-Env.md#Set up)', 'Home.md', '[x](./Products/Test-Env.md#set-up)'],
		['a nested heading', '[x](./Home.md#One#Two%20b)', 'Home.md', '[x](./Home.md#two-b)'],
		['a heading on the same page', '[x](#Set%20up)', 'Home.md', '[x](#set-up)'],
		['letter case in an image path', '![](../Attachments/Shot.PNG)', 'Products/Access.md', '![](../attachments/shot.png)'],
		['code in the link text', '[`Get-It`](Test-Env.md)', 'Home.md', '[`Get-It`](./Products/Test-Env.md)'],
		['a link round an image', '[![a](shot.png)](Test-Env.md)', 'Home.md', '[![a](./attachments/shot.png)](./Products/Test-Env.md)'],
		['brackets in the link text', '[[1]](Test-Env.md)', 'Home.md', '[[1]](./Products/Test-Env.md)'],
	])('fixes %s', (_, input, notePath, expected) => {
		const result = run(input, { notePath });
		expect(result.text).toBe(expected);
		expect(result.broken).toEqual([]);
		expect(run(result.text, { notePath }).repaired).toBe(0);
	});

	it.each([
		'[x](./Products/Intune.md)',
		'[x](Products/Intune.md)',
		'[x](./Products/Intune.md#Heading)',
		'[x](./Products/Intune.md#any-heading)',
		'[x](./attachments/doc.pdf#page=2)',
		'[x](./Products/../Products/Intune.md)',
		'[x](#heading) [y](https://a.test/x) [z](mailto:a@b.test) [q](?pagePath=x) [h](//host/x) [u](\\\\server\\share)',
		'![](attachments/shot.png)',
		'[x]()',
		'- [ ] a task [x](./Home.md)',
	])('leaves %s alone', (text) => unchanged(text));

	it('prefers the page ADO opens over one of the same name at the vault root', () => {
		const files = ['Intune.md', 'Products/Intune.md', 'Products/Access.md'];
		const result = convertEmbeds('[x](Intune.md)', () => 'Intune.md', {
			...nested,
			vault: createVaultIndex(files, ['Products']),
		});
		expect(result.text).toBe('[x](Intune.md)');
	});

	it('with "Repair paths" off changes nothing, and reports what ADO cannot follow', () => {
		const text = '[x](Test-Env.md) [y](./products/Intune.md) [z](./Products/Intune.md)';
		const result = run(text, { repairPaths: false });
		expect(result.text).toBe(text);
		expect(result.broken.map((b) => [b.link, b.reason])).toEqual([
			['(Test-Env.md)', 'path'],
			['(./products/Intune.md)', 'path'],
		]);
	});
});

describe('page links: headings', () => {
	it.each([
		['Set up', '#set-up'],
		// Ids read from the code wiki on 01/12/2026.
		['Step 2: Configure', '#step-2%3A-configure'],
		['Q & A', '#q-%26-a'],
		["What's new?", "#what's-new%3F"],
		['D-028 — `minAppVersion` raised', '#d-028-%E2%80%94-%60minappversion%60-raised'],
		// ADO's own id has the brackets as they are. It accepts them encoded.
		['Step 1 - Install (v2.0)', '#step-1---install-%28v2.0%29'],
		['???', '#%3F%3F%3F'],
		['^block', '#^block'],
	])('%s -> %s', (heading, expected) => {
		expect(adoAnchor(heading)).toBe(expected);
	});

	const headings = ['Step 2: Configure', 'C# notes', 'Set up', 'Set-up', "What's new?"];
	const headingsOf = (path: string) => (path === 'Products/Intune.md' || path === 'Home.md' ? headings : []);

	it.each([
		['[[Intune#Step 2 Configure]]', '[Intune > Step 2 Configure](./Products/Intune.md#step-2%3A-configure)'],
		['[[#Step 2 Configure]]', '[Step 2 Configure](#step-2%3A-configure)'],
		['[[#C notes]]', '[C notes](#c%23-notes)'],
		['[x](#Step%202%20Configure)', '[x](#step-2%3A-configure)'],
		['[x](./Products/Intune.md#Step%202%20Configure)', '[x](./Products/Intune.md#step-2%3A-configure)'],
		["[x](#What's%20new?)", "[x](#what's-new%3F)"],
		['[[Access#Step 2 Configure]]', '[Access > Step 2 Configure](./Products/Access.md#step-2-configure)'],
		['[[#Gone heading]]', '[Gone heading](#gone-heading)'],
	])('uses the heading as it is in the note linked to: %s', (input, expected) => {
		const result = run(input, { headingsOf });
		expect(result.text).toBe(expected);
		expect(run(result.text, { headingsOf }).repaired).toBe(0);
	});

	it('prefers the heading that is the same over one that only has the same letters', () => {
		expect(findHeading('set-up', headings)).toBe('Set-up');
		expect(findHeading('set up', headings)).toBe('Set up');
		expect(findHeading('???', ['!!!'])).toBe('???');
	});

	it('keeps the page of a PDF', () => {
		expect(run('[[doc.pdf#page=2]]').text).toContain('(./attachments/doc.pdf#page=2)');
	});

	it('leaves headings alone when "Repair paths" is off', () => {
		unchanged('[x](./Products/Intune.md#Set%20up) [y](#Set%20up)', { repairPaths: false });
	});
});

describe('page links: a page Prepare renamed', () => {
	it('keeps the words of the link, which Obsidian changed to the new name', () => {
		const index = createVaultIndex(['Home.md', 'My-note.md'], []);
		const options = { vault: index, renamedFrom: (path: string) => (path === 'My-note.md' ? 'My note.md' : undefined) };
		const convert = (text: string) => convertEmbeds(text, () => 'My-note.md', { notePath: 'Home.md', ...options }).text;
		expect(convert('[[My-note]]')).toBe('[My note](./My-note.md)');
		expect(convert('[[My-note#Set up]]')).toBe('[My note > Set up](./My-note.md#set-up)');
		expect(convert('[[My-note|Alias]]')).toBe('[Alias](./My-note.md)');
	});
});

describe('what changed', () => {
	it('lists image links and page links apart, as they were', () => {
		const result = run('![[shot.png|300]] [[Intune]] [x](Test-Env.md) ![a](shot.png) [y](#Set%20up) [z](./Home.md)');
		expect(result.images).toEqual(['![[shot.png|300]]', '![a](shot.png)']);
		expect(result.links).toEqual(['[[Intune]]', '[x](Test-Env.md)', '[y](#Set%20up)']);
		expect(result.images.length + result.links.length).toBe(result.converted + result.repaired);
	});

	it('shows inline code in the words of a link as "code"', () => {
		expect(run('[`Get-It`](Test-Env.md)').links).toEqual(['[code](Test-Env.md)']);
	});
});

describe('page links: reporting', () => {
	it.each([
		['[x](gone.md)', 'Home.md', '(gone.md)', 'missing'],
		['![x](gone.png)', 'Home.md', '!(gone.png)', 'missing'],
		['[x](./Test-Env.md)', 'Home.md', '(./Test-Env.md)', 'missing'],
		['[x](/gone)', 'Home.md', '(/gone)', 'missing'],
		['[x](Products/)', 'Home.md', '(Products/)', 'folder'],
		['[x](Services)', 'Home.md', '(Services)', 'folder'],
		['[x](Products/)', 'Products/Access.md', '(Products/)', 'folder'],
		['[x](../Services/)', 'Products/Access.md', '(../Services/)', 'folder'],
		['![](../../attachments/shot.png)', 'Products/Access.md', '!(../../attachments/shot.png)', 'above-root'],
		['[x](../../Home.md)', 'Products/Access.md', '(../../Home.md)', 'above-root'],
		['[`code`](gone.md)', 'Home.md', '(gone.md)', 'missing'],
	])('%s in %s', (text, notePath, link, reason) => {
		const result = run(text, { notePath });
		expect(result.text).toBe(text);
		expect(result.broken).toEqual([{ link, reason }]);
	});

	it('gives the path of a file in a dot-folder, which Obsidian does not index', () => {
		expect(run('![](/.attachments/up.png)').broken).toEqual([
			{ link: '!(/.attachments/up.png)', reason: 'missing', hiddenPath: '.attachments/up.png' },
		]);
	});

});

describe('replaceLinks: inline code', () => {
	it('puts every piece of inline code back where it was', () => {
		const text = 'a `x` [`y`](./z.md) ``q`r`` `[b](c.md)`';
		expect(replaceLinks(text, () => null)).toBe(text);
		const seen: (string | undefined)[] = [];
		replaceLinks(text, (link) => {
			seen.push(link.dest);
			return null;
		});
		expect(seen).toEqual(['./z.md']);
	});
});

describe('image embeds in a table', () => {
	it.each([
		['| ![[shot.png\\|300]] |', '| ![\\|300](./attachments/shot.png) |'],
		['| ![[shot.png\\|Diagram\\|300]] |', '| ![Diagram\\|300](./attachments/shot.png) |'],
		['| ![[shot.png\\|Diagram]] |', '| ![Diagram](./attachments/shot.png) |'],
		['![[shot.png|300]]', '![|300](./attachments/shot.png)'],
	])('%s -> %s', (input, expected) => {
		expect(run(input).text).toBe(expected);
		expect(run(input, { vault: undefined }).text).toBe(expected);
	});

	it('writes the size in ADO form', () => {
		expect(run('| ![[shot.png\\|300]] |', { imageSizeStyle: 'ado' }).text).toBe('| ![](./attachments/shot.png =300x) |');
	});

	it('reports a missing image', () => {
		expect(run('| ![[gone.png\\|300]] |').missing).toEqual(['gone.png']);
	});
});

describe('restoreLabels', () => {
	it.each([
		['the old name of a page', '[My note](./My%20note.md)', '[My-note](./My-note.md)', '[My note](./My-note.md)'],
		['a title and a heading', '[My note](My%20note.md#a "T")', '[My-note](My-note.md#a "T")', '[My note](My-note.md#a "T")'],
		['an image', '![my shot](my%20shot.png)', '![my-shot](my-shot.png)', '![my shot](my-shot.png)'],
		['a link among others', '[a](b.md) [[c]] [My note](x.md)', '[a](b.md) [[d]] [My-note](y.md)', '[a](b.md) [[d]] [My note](y.md)'],
	])('puts back %s', (_, before, after, expected) => {
		expect(restoreLabels(before, after)).toEqual({ text: expected, restored: 1 });
	});

	it.each([
		['the words did not change', '[My page](My%20note.md)', '[My page](My-note.md)'],
		['Obsidian did not update the link', '[My note](My%20note.md)', '[My note](My%20note.md)'],
		['a [[link]] changed', '[[My note]]', '[[My-note]]'],
		['the number of links differs', '[a](a.md) [My note](x.md)', '[My-note](y.md)'],
		['the kinds of link differ', '[[My note]] [a](a.md)', '[My-note](My-note.md) [[a]]'],
		['it is in code', '`[My note](x.md)`', '`[My-note](y.md)`'],
	])('changes nothing when %s', (_, before, after) => {
		expect(restoreLabels(before, after)).toEqual({ text: after, restored: 0 });
	});

	it('keeps the new path of an image inside a link', () => {
		const after = '[![a](my-shot.png)](My-note.md)';
		expect(restoreLabels('[![a](my%20shot.png)](My%20note.md)', after).text).toBe(after);
	});
});

describe('retargetLinks: letter case', () => {
	it('follows a renamed page when the link had the wrong letter case', () => {
		const result = retargetLinks('[x](./my%20note.md)', {
			oldNotePath: 'Home.md',
			newNotePath: 'Home.md',
			moved: new Map([['My note.md', 'My-note.md']]),
			resolve: () => null,
			encodeSpaces: true,
		});
		expect(result.text).toBe('[x](./My-note.md)');
	});
});

describe('landingPage', () => {
	it('has a heading and the pages directly in the folder', () => {
		const notes = ['Our-Products/Zed.md', 'Our-Products/A-Page.md', 'Our-Products/A-Page/Deep.md', 'Home.md', 'Our-Products.md'];
		expect(landingPage('Our-Products.md', notes, { encodeSpaces: true })).toBe(
			'# Our Products\n\n- [A Page](./Our-Products/A-Page.md)\n- [Zed](./Our-Products/Zed.md)\n',
		);
	});
	it('has only a heading when the folder has no pages of its own', () => {
		expect(landingPage('A/B.md', ['A/B/C/Deep.md'], { encodeSpaces: true })).toBe('# B\n');
	});
});

describe('overviewPairs', () => {
	it('finds an overview beside a landing page, whatever its letter case', () => {
		const files = ['Products.md', 'Products/Overview.md', 'Services/overview.md', 'overview.md', '.x.md', '.x/overview.md'];
		const pairs = overviewPairs(files);
		expect(pairs).toEqual([{ landing: 'Products.md', overview: 'Products/Overview.md' }]);
		expect(pairs.map(describeEmptyLanding)[0]).toContain('Move the text into Products.md');
	});
});

describe('linkSettingWarnings', () => {
	it('says nothing when both settings are right', () => {
		expect(linkSettingWarnings('{"useMarkdownLinks": true, "newLinkFormat": "relative"}')).toEqual([]);
	});
	it("warns about Obsidian's defaults, which it does not save", () => {
		expect(linkSettingWarnings(null)).toHaveLength(2);
		expect(linkSettingWarnings('{}')).toHaveLength(2);
	});
	it('warns about each setting on its own', () => {
		expect(linkSettingWarnings('{"useMarkdownLinks": true, "newLinkFormat": "absolute"}')[0]).toContain('New link format');
		expect(linkSettingWarnings('{"useMarkdownLinks": false, "newLinkFormat": "relative"}')[0]).toContain('Wikilinks');
	});
	it('says nothing about a file it cannot read', () => {
		expect(linkSettingWarnings('{broken')).toEqual([]);
		expect(linkSettingWarnings('[]')).toEqual([]);
	});
});
