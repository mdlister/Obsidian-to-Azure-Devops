import { describe, expect, it } from 'vitest';
import { relativePath, resolveRelative } from './paths';

describe('resolveRelative', () => {
	it('resolves ./ from the note folder', () => {
		expect(resolveRelative('Home.md', './a.png')).toBe('a.png');
		expect(resolveRelative('Guides/Setup.md', './img/a.png')).toBe('Guides/img/a.png');
	});

	it('resolves ../ up through the folders', () => {
		expect(resolveRelative('Guides/Setup.md', '../attachments/a.png')).toBe('attachments/a.png');
		expect(resolveRelative('Guides/Network/VLANs.md', '../../attachments/a.png')).toBe(
			'attachments/a.png',
		);
	});

	it('returns null when the link goes above the vault root', () => {
		expect(resolveRelative('Home.md', '../a.png')).toBeNull();
		expect(resolveRelative('Guides/Setup.md', '../../a.png')).toBeNull();
	});

	it('keeps spaces and accepts backslashes', () => {
		expect(resolveRelative('Guides\\Setup.md', '..\\My images\\a b.png')).toBe('My images/a b.png');
	});
});

describe('relativePath: cases from the Test Plan', () => {
	it.each([
		['Home.md', 'attachments/a.png', './attachments/a.png'],
		['Guides/Setup.md', 'attachments/a.png', '../attachments/a.png'],
		['Guides/Network/VLANs.md', 'attachments/a.png', '../../attachments/a.png'],
		['docs/Guides/Setup.md', 'docs/attachments/a.png', '../attachments/a.png'],
		['Guides/Setup.md', 'Guides/img/a.png', './img/a.png'],
		['Home.md', 'attachments/My shot.png', './attachments/My%20shot.png'],
		['Home.md', 'attachments/a (1).png', './attachments/a%20%281%29.png'],
	])('%s + %s -> %s', (note, image, expected) => {
		expect(relativePath(note, image)).toBe(expected);
	});
});

describe('relativePath: folder layouts', () => {
	it('uses ./ when the image is in the same folder as the note', () => {
		expect(relativePath('Guides/Setup.md', 'Guides/a.png')).toBe('./a.png');
	});

	it('goes up and across when the image is in a different top-level folder', () => {
		expect(relativePath('Guides/Setup.md', 'Other/img/a.png')).toBe('../Other/img/a.png');
	});

	it('goes up past the shared folder only as far as needed', () => {
		expect(relativePath('docs/Guides/Network/VLANs.md', 'docs/attachments/a.png')).toBe(
			'../../attachments/a.png',
		);
		expect(relativePath('docs/Guides/Network/VLANs.md', 'docs/Guides/img/a.png')).toBe(
			'../img/a.png',
		);
	});

	it('does not treat a folder with a shared name prefix as a shared folder', () => {
		expect(relativePath('Guides/Setup.md', 'Guides-old/a.png')).toBe('../Guides-old/a.png');
	});

	it('handles an image folder nested deeper than the note', () => {
		expect(relativePath('Home.md', 'a/b/c/d.png')).toBe('./a/b/c/d.png');
	});

	it('always starts with ./ or ../', () => {
		const notes = ['Home.md', 'A/B.md', 'A/B/C.md'];
		const images = ['x.png', 'attachments/x.png', 'A/x.png', 'A/B/img/x.png'];
		for (const note of notes) {
			for (const image of images) {
				expect(relativePath(note, image)).toMatch(/^\.\.?\//);
			}
		}
	});
});

describe('relativePath: input and separators', () => {
	it('accepts Windows backslashes and always writes forward slashes', () => {
		expect(relativePath('Guides\\Network\\VLANs.md', 'attachments\\a.png')).toBe(
			'../../attachments/a.png',
		);
	});
});

describe('relativePath: encoding', () => {
	it('encodes characters that break a Markdown link', () => {
		expect(relativePath('Home.md', 'attachments/a#b.png')).toBe('./attachments/a%23b.png');
		expect(relativePath('Home.md', 'attachments/a?b.png')).toBe('./attachments/a%3Fb.png');
		expect(relativePath('Home.md', 'attachments/100%.png')).toBe('./attachments/100%25.png');
		expect(relativePath('Home.md', 'attachments/[a].png')).toBe('./attachments/%5Ba%5D.png');
		expect(relativePath('Home.md', 'attachments/<a>.png')).toBe('./attachments/%3Ca%3E.png');
	});

	it('encodes spaces in folder names as well as the file name', () => {
		expect(relativePath('Home.md', 'My images/My shot.png')).toBe('./My%20images/My%20shot.png');
	});

	it('leaves non-ASCII characters readable', () => {
		expect(relativePath('Home.md', 'attachments/café.png')).toBe('./attachments/café.png');
	});

	it('does not encode the slashes between folders', () => {
		expect(relativePath('Home.md', 'a/b/c.png')).toBe('./a/b/c.png');
	});

	it('keeps spaces when encodeSpaces is off, but still encodes other characters', () => {
		const options = { encodeSpaces: false };
		expect(relativePath('Home.md', 'attachments/My shot.png', options)).toBe(
			'./attachments/My shot.png',
		);
		expect(relativePath('Home.md', 'attachments/a (1).png', options)).toBe(
			'./attachments/a %281%29.png',
		);
	});

	it('encodes spaces by default', () => {
		expect(relativePath('Home.md', 'My shot.png', {})).toBe('./My%20shot.png');
	});
});
