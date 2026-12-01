import { describe, expect, it } from 'vitest';
import { convertEmbeds, type ConvertOptions } from './convert';

const FILES = [
	'attachments/shot.png',
	'attachments/My shot.png',
	'attachments/a.png',
	'attachments/doc.pdf',
	'attachments/access-flow.png',
	'attachments/Invoice INV-0002.pdf',
	'sub/deep.png',
	'Some note.md',
	'v1.2 notes.md',
];

/** Stands in for Obsidian's link resolver: full path, or the end of a path, or a note name. */
function resolver(link: string): string | null {
	return FILES.find((f) => f === link || f.endsWith('/' + link) || f === link + '.md') ?? null;
}

function run(text: string, options: Partial<ConvertOptions> = {}) {
	return convertEmbeds(text, resolver, { notePath: 'Home.md', ...options });
}

describe('convertEmbeds: image embeds', () => {
	it('converts a basic embed', () => {
		const result = run('![[shot.png]]');
		expect(result.text).toBe('![](./attachments/shot.png)');
		expect(result.converted).toBe(1);
		expect(result.missing).toEqual([]);
	});

	it('carries an alias over as alt text', () => {
		expect(run('![[shot.png|Network diagram]]').text).toBe(
			'![Network diagram](./attachments/shot.png)',
		);
	});

	it('keeps a size in Obsidian style', () => {
		expect(run('![[shot.png|300]]').text).toBe('![|300](./attachments/shot.png)');
		expect(run('![[shot.png|300x200]]').text).toBe('![|300x200](./attachments/shot.png)');
	});

	it('keeps alt text and size together', () => {
		expect(run('![[shot.png|Alt text|300]]').text).toBe('![Alt text|300](./attachments/shot.png)');
	});

	it('writes a size in ADO style when asked', () => {
		const ado = { imageSizeStyle: 'ado' } as const;
		expect(run('![[shot.png|300]]', ado).text).toBe('![](./attachments/shot.png =300x)');
		expect(run('![[shot.png|300x200]]', ado).text).toBe('![](./attachments/shot.png =300x200)');
		expect(run('![[shot.png|Alt text|300]]', ado).text).toBe(
			'![Alt text](./attachments/shot.png =300x)',
		);
		expect(run('![[shot.png|Alt text]]', ado).text).toBe('![Alt text](./attachments/shot.png)');
	});

	it('encodes spaces in the path by default', () => {
		expect(run('![[My shot.png]]').text).toBe('![](./attachments/My%20shot.png)');
	});

	it('leaves spaces alone when encodeSpaces is off', () => {
		expect(run('![[My shot.png]]', { encodeSpaces: false }).text).toBe(
			'![](./attachments/My shot.png)',
		);
	});

	it('uses the real location of the file, whatever the link says', () => {
		expect(run('![[deep.png]]').text).toBe('![](./sub/deep.png)');
		expect(run('![[sub/deep.png]]').text).toBe('![](./sub/deep.png)');
	});

	it('writes the path relative to the note, however deep it is', () => {
		expect(run('![[shot.png]]', { notePath: 'Guides/Setup.md' }).text).toBe(
			'![](../attachments/shot.png)',
		);
		expect(run('![[shot.png]]', { notePath: 'Guides/Network/VLANs.md' }).text).toBe(
			'![](../../attachments/shot.png)',
		);
	});

	it('converts two embeds on one line', () => {
		expect(run('![[shot.png]] and ![[a.png]]').text).toBe(
			'![](./attachments/shot.png) and ![](./attachments/a.png)',
		);
		expect(run('![[shot.png]] and ![[a.png]]').converted).toBe(2);
	});

	it('keeps surrounding text, line endings and blank lines', () => {
		const input = 'Title\r\n\r\nSee ![[shot.png]] here.\r\nEnd\r\n';
		expect(run(input).text).toBe('Title\r\n\r\nSee ![](./attachments/shot.png) here.\r\nEnd\r\n');
	});

	it('matches image extensions in any case', () => {
		const upper = convertEmbeds('![[X.PNG]]', () => 'attachments/X.PNG', { notePath: 'Home.md' });
		expect(upper.text).toBe('![](./attachments/X.PNG)');
	});
});

describe('convertEmbeds: things that are not images', () => {
	it('leaves a note embed unchanged and does not report it', () => {
		const result = run('![[Some note]]');
		expect(result.text).toBe('![[Some note]]');
		expect(result.converted).toBe(0);
		expect(result.missing).toEqual([]);
	});

	it('leaves embeds of a heading or block unchanged', () => {
		expect(run('![[Some note#Heading]]').text).toBe('![[Some note#Heading]]');
		expect(run('![[Some note#^abc123]]').text).toBe('![[Some note#^abc123]]');
	});

	it('leaves an unresolved note embed unchanged and does not report it', () => {
		const result = run('![[Not written yet]]');
		expect(result.text).toBe('![[Not written yet]]');
		expect(result.missing).toEqual([]);
	});

	it('leaves a note whose name contains a dot unchanged', () => {
		expect(run('![[v1.2 notes]]').text).toBe('![[v1.2 notes]]');
	});

	it('leaves a missing image unchanged and reports it', () => {
		const result = run('![[missing.png]]');
		expect(result.text).toBe('![[missing.png]]');
		expect(result.converted).toBe(0);
		expect(result.missing).toEqual(['missing.png']);
	});

	it('reports each missing file once', () => {
		expect(run('![[missing.png]] ![[missing.png]] ![[gone.jpg]]').missing).toEqual([
			'missing.png',
			'gone.jpg',
		]);
	});

	it('turns a non-image attachment into a plain link', () => {
		const result = run('![[doc.pdf]]');
		expect(result.text).toBe('[doc.pdf](./attachments/doc.pdf)');
		expect(result.converted).toBe(1);
	});

	it('uses the alias as the link text for a non-image attachment', () => {
		expect(run('![[doc.pdf|The spec]]').text).toBe('[The spec](./attachments/doc.pdf)');
	});

	it('reports a missing non-image attachment', () => {
		const result = run('![[gone.pdf]]');
		expect(result.text).toBe('![[gone.pdf]]');
		expect(result.missing).toEqual(['gone.pdf']);
	});
});

describe('convertEmbeds: code', () => {
	it('leaves an embed inside a fenced code block unchanged', () => {
		const input = 'Before\n```\n![[shot.png]]\n```\nAfter ![[a.png]]';
		expect(run(input).text).toBe('Before\n```\n![[shot.png]]\n```\nAfter ![](./attachments/a.png)');
	});

	it('handles a fence with a language and a tilde fence', () => {
		expect(run('```md\n![[shot.png]]\n```').text).toBe('```md\n![[shot.png]]\n```');
		expect(run('~~~\n![[shot.png]]\n~~~').text).toBe('~~~\n![[shot.png]]\n~~~');
	});

	it('does not close a fence early on a shorter or different fence', () => {
		const input = '````\n```\n![[shot.png]]\n```\n````\n![[a.png]]';
		expect(run(input).text).toBe('````\n```\n![[shot.png]]\n```\n````\n![](./attachments/a.png)');
	});

	it('treats an unclosed fence as code to the end of the note', () => {
		expect(run('```\n![[shot.png]]').text).toBe('```\n![[shot.png]]');
	});

	it('leaves an embed inside inline code unchanged', () => {
		expect(run('Write `![[shot.png]]` to embed').text).toBe('Write `![[shot.png]]` to embed');
	});

	it('still converts an embed on the same line as inline code', () => {
		expect(run('`code` then ![[shot.png]]').text).toBe('`code` then ![](./attachments/shot.png)');
	});

	it('leaves a Markdown image link inside code unchanged', () => {
		expect(run('```\n![](access-flow.png)\n```').text).toBe('```\n![](access-flow.png)\n```');
		expect(run('Use `![](access-flow.png)`').text).toBe('Use `![](access-flow.png)`');
	});
});

describe('convertEmbeds: repairing Markdown image links', () => {
	it('adds the folder to a link that has none', () => {
		const result = run('![Access Flow](access-flow.png)');
		expect(result.text).toBe('![Access Flow](./attachments/access-flow.png)');
		expect(result.repaired).toBe(1);
		expect(result.converted).toBe(0);
	});

	it('repairs a link with an encoded space', () => {
		expect(run('![](My%20shot.png)').text).toBe('![](./attachments/My%20shot.png)');
	});

	it('keeps the title', () => {
		expect(run('![a](access-flow.png "Flow")').text).toBe(
			'![a](./attachments/access-flow.png "Flow")',
		);
	});

	it('repairs the depth for a note in a folder', () => {
		expect(run('![](access-flow.png)', { notePath: 'Guides/Setup.md' }).text).toBe(
			'![](../attachments/access-flow.png)',
		);
	});

	it('does nothing when repairPaths is off', () => {
		const result = run('![Access Flow](access-flow.png)', { repairPaths: false });
		expect(result.text).toBe('![Access Flow](access-flow.png)');
		expect(result.repaired).toBe(0);
	});

	it('still converts embeds when repairPaths is off', () => {
		expect(run('![[shot.png]]', { repairPaths: false }).text).toBe('![](./attachments/shot.png)');
	});

	it('leaves a link that is already correct unchanged', () => {
		const result = run('![](./attachments/a.png)');
		expect(result.text).toBe('![](./attachments/a.png)');
		expect(result.repaired).toBe(0);
	});

	it('leaves a correct link unchanged when only the leading ./ is missing', () => {
		expect(run('![](attachments/a.png)').text).toBe('![](attachments/a.png)');
	});

	it('leaves a link that already goes up a folder unchanged', () => {
		expect(run('![](../attachments/a.png)', { notePath: 'Guides/Setup.md' }).text).toBe(
			'![](../attachments/a.png)',
		);
	});

	it('leaves web and data images unchanged', () => {
		expect(run('![](https://example.com/a.png)').text).toBe('![](https://example.com/a.png)');
		expect(run('![](data:image/png;base64,AAAA)').text).toBe('![](data:image/png;base64,AAAA)');
	});

	it('leaves a link it cannot find unchanged, without reporting it', () => {
		const result = run('![](nothing.png)');
		expect(result.text).toBe('![](nothing.png)');
		expect(result.missing).toEqual([]);
	});

	it('repairs a plain link to an attachment, as well as an image link', () => {
		expect(run('[Flow](access-flow.png)').text).toBe('[Flow](./attachments/access-flow.png)');
		expect(run('[doc.pdf](doc.pdf)').text).toBe('[doc.pdf](./attachments/doc.pdf)');
	});

	it('leaves a plain link to a note unchanged', () => {
		expect(run('[Note](Some note.md)').text).toBe('[Note](Some note.md)');
		expect(run('[Note](Some%20note.md)').text).toBe('[Note](Some%20note.md)');
	});

	it('leaves web, mail and heading links unchanged', () => {
		expect(run('[x](https://example.com/a b)').text).toBe('[x](https://example.com/a b)');
		expect(run('[x](mailto:a@b.test)').text).toBe('[x](mailto:a@b.test)');
		expect(run('[x](#Heading)').text).toBe('[x](#Heading)');
	});
});

describe('convertEmbeds: bringing existing links in line with the settings', () => {
	it('encodes raw spaces in a relative image link', () => {
		const result = run('![](./attachments/My shot.png)');
		expect(result.text).toBe('![](./attachments/My%20shot.png)');
		expect(result.repaired).toBe(1);
	});

	it('encodes raw spaces in a relative attachment link', () => {
		expect(run('[Invoice INV-0002.pdf](./attachments/Invoice INV-0002.pdf)').text).toBe(
			'[Invoice INV-0002.pdf](./attachments/Invoice%20INV-0002.pdf)',
		);
	});

	it('removes the encoding when encodeSpaces is off', () => {
		expect(run('![](./attachments/My%20shot.png)', { encodeSpaces: false }).text).toBe(
			'![](./attachments/My shot.png)',
		);
	});

	it('handles ../ links from a note in a folder', () => {
		expect(run('![](../attachments/My shot.png)', { notePath: 'Guides/Setup.md' }).text).toBe(
			'![](../attachments/My%20shot.png)',
		);
	});

	it('fixes a ./name link when the file is elsewhere, finding it by name', () => {
		expect(run('![](./My shot.png)').text).toBe('![](./attachments/My%20shot.png)');
	});

	it('leaves a relative link with folders that match no file unchanged', () => {
		expect(run('![](./attachments/shot.png)', { notePath: 'Guides/Setup.md' }).text).toBe(
			'![](./attachments/shot.png)',
		);
	});

	it('leaves a relative link to a file that does not exist unchanged', () => {
		expect(run('![](./attachments/gone file.png)').text).toBe('![](./attachments/gone file.png)');
	});

	it('keeps an ADO size and a title', () => {
		expect(run('![](./attachments/My shot.png =300x)').text).toBe(
			'![](./attachments/My%20shot.png =300x)',
		);
		expect(run('![a](./attachments/My shot.png "Shot")').text).toBe(
			'![a](./attachments/My%20shot.png "Shot")',
		);
	});

	it('leaves a link that goes above the vault root unchanged', () => {
		expect(run('![](../x.png)').text).toBe('![](../x.png)');
	});

	it('leaves an empty link unchanged', () => {
		expect(run('![]()').text).toBe('![]()');
	});

	it('does nothing to relative links when repairPaths is off', () => {
		expect(run('![](./attachments/My shot.png)', { repairPaths: false }).text).toBe(
			'![](./attachments/My shot.png)',
		);
	});

	it('changes nothing on a second run', () => {
		const input = '![](./attachments/My shot.png)\n[Invoice INV-0002.pdf](./attachments/Invoice INV-0002.pdf)';
		const first = run(input);
		expect(run(first.text).text).toBe(first.text);
		expect(run(first.text).repaired).toBe(0);
	});
});

describe('convertEmbeds: links from the wiki root', () => {
	it('repairs a /attachments/ link to the relative path', () => {
		const result = run('![image.png](/attachments/shot.png)', { notePath: 'Guides/Setup.md' });
		expect(result.text).toBe('![image.png](../attachments/shot.png)');
		expect(result.repaired).toBe(1);
	});

	it('repairs a /.attachments/ link, as ADO writes it, finding the file by name', () => {
		expect(run('![image.png](/.attachments/My%20shot.png =300x)').text).toBe(
			'![image.png](./attachments/My%20shot.png =300x)',
		);
	});

	it('repairs a root link to a file in another folder', () => {
		expect(run('![](/sub/deep.png)', { notePath: 'Guides/Setup.md' }).text).toBe('![](../sub/deep.png)');
	});

	it('leaves a root link it cannot find unchanged, without reporting it', () => {
		const result = run('![](/.attachments/gone.png)');
		expect(result.text).toBe('![](/.attachments/gone.png)');
		expect(result.missing).toEqual([]);
	});

	it('leaves a root link to a note, and a //host link, unchanged', () => {
		expect(run('[Note](/Some%20note.md)').text).toBe('[Note](/Some%20note.md)');
		expect(run('![](//cdn.example.com/shot.png)').text).toBe('![](//cdn.example.com/shot.png)');
		expect(run('![](/)').text).toBe('![](/)');
	});

	it('leaves root links alone when repairPaths is off', () => {
		expect(run('![](/.attachments/shot.png)', { repairPaths: false }).text).toBe('![](/.attachments/shot.png)');
	});

	it('changes nothing on a second run', () => {
		const input = '![](/.attachments/shot.png)\n![](/attachments/a.png)';
		const first = run(input);
		expect(run(first.text).text).toBe(first.text);
		expect(run(first.text).repaired).toBe(0);
	});
});

describe('convertEmbeds: whole notes', () => {
	it('returns identical text when there is nothing to convert', () => {
		const input = '# Title\n\nJust text, a [link](page.md) and ![web](https://x.test/a.png).\n';
		const result = run(input);
		expect(result.text).toBe(input);
		expect(result.converted).toBe(0);
		expect(result.repaired).toBe(0);
		expect(result.missing).toEqual([]);
	});

	it('changes nothing on a second run', () => {
		const input = [
			'![[shot.png|Alt|300]]',
			'![[My shot.png]]',
			'![[doc.pdf]]',
			'![Access Flow](access-flow.png)',
			'![[missing.png]]',
			'![[Some note]]',
		].join('\n');
		const first = run(input);
		const second = run(first.text);
		expect(second.text).toBe(first.text);
		expect(second.converted).toBe(0);
		expect(second.repaired).toBe(0);
	});

	it('converts a note with mixed embeds and counts them', () => {
		const input = [
			'![[shot.png]]',
			'![[Some note]]',
			'![[doc.pdf]]',
			'![[missing.png]]',
			'![x](access-flow.png)',
		].join('\n');
		const result = run(input);
		expect(result.text).toBe(
			[
				'![](./attachments/shot.png)',
				'![[Some note]]',
				'[doc.pdf](./attachments/doc.pdf)',
				'![[missing.png]]',
				'![x](./attachments/access-flow.png)',
			].join('\n'),
		);
		expect(result.converted).toBe(2);
		expect(result.repaired).toBe(1);
		expect(result.missing).toEqual(['missing.png']);
	});
});
