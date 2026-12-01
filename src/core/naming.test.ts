import { describe, expect, it } from 'vitest';
import { nextFileName, uniqueFileName } from './naming';

const PATTERN = '{note}-{n}';

describe('nextFileName: cases from the Test Plan', () => {
	it('starts at 1 when no files exist', () => {
		expect(nextFileName(PATTERN, 'Setup', [])).toBe('Setup-1.png');
	});

	it('moves to 2 when Setup-1.png exists', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Setup-1.png'])).toBe('Setup-2.png');
	});

	it('turns spaces in the note name into hyphens', () => {
		expect(nextFileName(PATTERN, 'My Setup Guide', [])).toBe('My-Setup-Guide-1.png');
	});

	it('removes characters ADO dislikes from the note name', () => {
		expect(nextFileName(PATTERN, 'Note #1: What? 100%', [])).toBe('Note-1-What-100-1.png');
	});
});

describe('nextFileName: numbering', () => {
	it('uses the first free number, filling gaps', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Setup-1.png', 'Setup-3.png'])).toBe('Setup-2.png');
	});

	it('skips every number that is taken', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Setup-1.png', 'Setup-2.png', 'Setup-3.png'])).toBe(
			'Setup-4.png',
		);
	});

	it('ignores files that belong to other notes', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Other-1.png', 'Setup-Guide-1.png'])).toBe('Setup-1.png');
	});

	it('compares names without regard to case', () => {
		expect(nextFileName(PATTERN, 'Setup', ['SETUP-1.PNG'])).toBe('Setup-2.png');
	});

	it('treats a different extension as a different file', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Setup-1.jpg'])).toBe('Setup-1.png');
	});
});

describe('nextFileName: extension', () => {
	it('uses the extension it is given', () => {
		expect(nextFileName(PATTERN, 'Setup', [], 'jpg')).toBe('Setup-1.jpg');
	});

	it('accepts a leading dot and any case', () => {
		expect(nextFileName(PATTERN, 'Setup', [], '.JPG')).toBe('Setup-1.jpg');
	});

	it('falls back to png when the extension is blank', () => {
		expect(nextFileName(PATTERN, 'Setup', [], '')).toBe('Setup-1.png');
	});

	it('checks for clashes using the extension it is given', () => {
		expect(nextFileName(PATTERN, 'Setup', ['Setup-1.jpg'], 'jpg')).toBe('Setup-2.jpg');
	});
});

describe('nextFileName: patterns', () => {
	it('uses text around the placeholders', () => {
		expect(nextFileName('img-{note}-{n}', 'Setup', [])).toBe('img-Setup-1.png');
		expect(nextFileName('{n}_{note}', 'Setup', [])).toBe('1_Setup.png');
	});

	it('uses the plain name when the pattern has no {n} and it is free', () => {
		expect(nextFileName('{note}', 'Setup', [])).toBe('Setup.png');
	});

	it('adds a number from 2 when the pattern has no {n} and the name is taken', () => {
		expect(nextFileName('{note}', 'Setup', ['Setup.png'])).toBe('Setup-2.png');
		expect(nextFileName('{note}', 'Setup', ['Setup.png', 'Setup-2.png'])).toBe('Setup-3.png');
	});

	it('replaces every {note} and {n}', () => {
		expect(nextFileName('{note}-{note}-{n}', 'A', [])).toBe('A-A-1.png');
	});

	it('cleans the whole name, not only the note name', () => {
		expect(nextFileName('my shot: {note} {n}', 'Setup', [])).toBe('my-shot-Setup-1.png');
	});
});

describe('nextFileName: cleaning', () => {
	it('collapses repeated hyphens and trims them from the ends', () => {
		expect(nextFileName(PATTERN, '  --Setup -- Guide--  ', [])).toBe('Setup-Guide-1.png');
	});

	it('removes slashes, so a name never becomes a path', () => {
		expect(nextFileName(PATTERN, 'a/b\\c', [])).toBe('abc-1.png');
	});

	it('removes brackets, quotes and other link-breaking characters', () => {
		expect(nextFileName(PATTERN, 'a (draft) [v2] "x" <y> *z* |', [])).toBe('a-draft-v2-x-y-z-1.png');
	});

	it('keeps accented letters, dots and underscores', () => {
		expect(nextFileName(PATTERN, 'Café v1.2_final', [])).toBe('Café-v1.2_final-1.png');
	});

	it('falls back to image when nothing is left of the name', () => {
		expect(nextFileName('{note}', '???', [])).toBe('image.png');
		expect(nextFileName('{note}', '', [])).toBe('image.png');
	});

	it('does not leave a trailing dot before the extension', () => {
		expect(nextFileName('{note}', 'Setup.', [])).toBe('Setup.png');
	});
});

describe('uniqueFileName', () => {
	it('keeps a free name', () => {
		expect(uniqueFileName('notes.txt', [])).toBe('notes.txt');
	});
	it('adds a number when taken, ignoring case', () => {
		expect(uniqueFileName('notes.txt', ['Notes.TXT'])).toBe('notes-2.txt');
		expect(uniqueFileName('notes.txt', ['notes.txt', 'notes-2.txt'])).toBe('notes-3.txt');
	});
	it('cleans the name and handles no extension', () => {
		expect(uniqueFileName('my notes (1).txt', [])).toBe('my-notes-1.txt');
		expect(uniqueFileName('README', [])).toBe('README');
	});
});
