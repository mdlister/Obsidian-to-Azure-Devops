import { describe, expect, it } from 'vitest';
import { describeResult, lineEdits } from './edits';

describe('lineEdits', () => {
	it('returns no edits when the text is identical', () => {
		expect(lineEdits('a\nb\nc', 'a\nb\nc')).toEqual([]);
	});

	it('returns one edit per changed line, with its line number', () => {
		expect(lineEdits('a\n![[x.png]]\nc\n![[y.png]]', 'a\n![](./x.png)\nc\n![](./y.png)')).toEqual([
			{ line: 1, oldText: '![[x.png]]', newText: '![](./x.png)' },
			{ line: 3, oldText: '![[y.png]]', newText: '![](./y.png)' },
		]);
	});

	it('handles a change on the first and last line', () => {
		expect(lineEdits('x\nb\nz', 'X\nb\nZ')).toEqual([
			{ line: 0, oldText: 'x', newText: 'X' },
			{ line: 2, oldText: 'z', newText: 'Z' },
		]);
	});

	it('handles a note with a single line', () => {
		expect(lineEdits('![[x.png]]', '![](./x.png)')).toEqual([
			{ line: 0, oldText: '![[x.png]]', newText: '![](./x.png)' },
		]);
	});

	it('returns null when the number of lines differs', () => {
		expect(lineEdits('a\nb', 'a\nb\nc')).toBeNull();
		expect(lineEdits('a\nb\nc', 'a')).toBeNull();
	});

	it('keeps blank lines in place', () => {
		expect(lineEdits('a\n\n![[x.png]]\n', 'a\n\n![](./x.png)\n')).toEqual([
			{ line: 2, oldText: '![[x.png]]', newText: '![](./x.png)' },
		]);
	});
});

describe('describeResult', () => {
	const none = { converted: 0, repaired: 0, missing: [] as string[] };

	it('says there is nothing to do when nothing changed', () => {
		expect(describeResult(none)).toBe('No image links to convert.');
	});

	it('counts converted links, singular and plural', () => {
		expect(describeResult({ ...none, converted: 1 })).toBe('Converted 1 image link.');
		expect(describeResult({ ...none, converted: 3 })).toBe('Converted 3 image links.');
	});

	it('counts repaired paths, singular and plural', () => {
		expect(describeResult({ ...none, repaired: 1 })).toBe('Repaired 1 path.');
		expect(describeResult({ ...none, repaired: 2 })).toBe('Repaired 2 paths.');
	});

	it('joins converted and repaired counts', () => {
		expect(describeResult({ ...none, converted: 2, repaired: 1 })).toBe(
			'Converted 2 image links. Repaired 1 path.',
		);
	});

	it('lists missing files and says they were left alone', () => {
		expect(describeResult({ ...none, missing: ['a.png'] })).toBe(
			'Could not find 1 file, left unchanged: a.png.',
		);
		expect(describeResult({ ...none, converted: 1, missing: ['a.png', 'b.png'] })).toBe(
			'Converted 1 image link. Could not find 2 files, left unchanged: a.png, b.png.',
		);
	});
});
