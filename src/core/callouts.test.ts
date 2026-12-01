import { describe, expect, it } from 'vitest';
import { calloutsToAdo, calloutsToObsidian } from './callouts';

const BOTH_WAYS: [string, string, string][] = [
	['a title and a message', '> [!important] Check backups\n> Run this.', '> **❗ Important: Check backups**\n>\n> Run this.'],
	['no title', '> [!note]\n> Text', '> **📝 Note**\n>\n> Text'],
	['no message', '> [!tip] Just a title', '> **💡 Tip: Just a title**'],
	['a type with two names', '> [!caution]\n> Text', '> **⚠️ Caution**\n>\n> Text'],
	['an acronym', '> [!faq] Why?\n> Because', '> **❓ FAQ: Why?**\n>\n> Because'],
	['a type Obsidian does not know', '> [!my-type]\n> Text', '> **📝 My-type**\n>\n> Text'],
	['a title with bold text', '> [!note] Read **this**\n> Text', '> **📝 Note:** Read **this**\n>\n> Text'],
	['a title with a colon', '> [!note] Step 1: start\n> Text', '> **📝 Note: Step 1: start**\n>\n> Text'],
	['several paragraphs and a list', '> [!info]\n> One\n>\n> - Two\n\nAfter', '> **ℹ️ Info**\n>\n> One\n>\n> - Two\n\nAfter'],
	['a callout in a callout', '> [!a] A\n> > [!note] B\n> > Text', '> **📝 A: A**\n>\n> > **📝 Note: B**\n> >\n> > Text'],
	['a callout in a list', '- > [!tip] T\n  > Text', '- > **💡 Tip: T**\n  >\n  > Text'],
	['code in a callout', '> [!example]\n> ```\n> [!note]\n> ```', '> **🧪 Example**\n>\n> ```\n> [!note]\n> ```'],
	['Windows line ends', '> [!note] T\r\n> Text\r\n', '> **📝 Note: T**\r\n>\r\n> Text\r\n'],
	['two callouts', '> [!note] A\n> 1\n\n> [!bug] B\n> 2', '> **📝 Note: A**\n>\n> 1\n\n> **🐞 Bug: B**\n>\n> 2'],
];

describe('callouts, both ways', () => {
	it.each(BOTH_WAYS)('%s', (_, obsidian, ado) => {
		expect(calloutsToAdo(obsidian).text).toBe(ado);
		expect(calloutsToObsidian(ado).text).toBe(obsidian);
	});

	it.each(BOTH_WAYS)('changes nothing the second time: %s', (_, obsidian, ado) => {
		expect(calloutsToAdo(ado)).toEqual({ text: ado, callouts: [] });
		expect(calloutsToObsidian(obsidian)).toEqual({ text: obsidian, callouts: [] });
	});
});

describe('calloutsToAdo', () => {
	it.each([
		['letter case', '> [!IMPORTANT] T', '> **❗ Important: T**'],
		['a fold marker', '> [!note]- T\n> x', '> **📝 Note: T**\n>\n> x'],
		['a theme setting', '> [!note|right] T', '> **📝 Note: T**'],
		['an empty line already there', '> [!note]\n>\n> x', '> **📝 Note**\n>\n> x'],
		['no space after the >', '>[!note] T\n>x', '>**📝 Note: T**\n>\n>x'],
	])('copes with %s', (_, input, expected) => {
		expect(calloutsToAdo(input).text).toBe(expected);
	});

	it.each([
		'> A quote\n> [!note] not the first line',
		'> A quote\n>\n> [!note] not the first line',
		'[!note] not a quote',
		'```\n> [!note] in code\n```',
		'---\nx: "> [!note]"\n---\n',
		'> An ordinary quote',
	])('leaves %j alone', (text) => {
		expect(calloutsToAdo(text)).toEqual({ text, callouts: [] });
	});

	it('lists what it changed', () => {
		expect(calloutsToAdo('> [!note] A\n> x\n\n> [!tip]').callouts).toEqual(['[!note] A', '[!tip]']);
	});
});

describe('calloutsToObsidian', () => {
	it.each([
		'> **Bold** quote',
		'> **Warning**\n> Text',
		'> **⚠️ Note**',
		'> **🎉 Party**',
		'> Text\n> **📝 Note**',
		'**📝 Note**',
		'> **📝 Note** and more',
		'```\n> **📝 Note**\n```',
	])('leaves %j alone', (text) => {
		expect(calloutsToObsidian(text)).toEqual({ text, callouts: [] });
	});

	it('knows an icon without its colour mark', () => {
		expect(calloutsToObsidian('> **⚠ Warning: T**').text).toBe('> [!warning] T');
	});
});
