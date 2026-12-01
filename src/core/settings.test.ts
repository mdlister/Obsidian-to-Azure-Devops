import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from './settings';

describe('DEFAULT_SETTINGS', () => {
	it('matches the Settings table on the Design page', () => {
		expect(DEFAULT_SETTINGS).toEqual({
			attachmentsFolder: 'attachments',
			handlePasteAndDrop: true,
			fileNamePattern: '{note}-{n}',
			encodeSpaces: true,
			repairPaths: true,
			imageSizeStyle: 'obsidian',
			convertCallouts: true,
		});
	});
});

describe('mergeSettings', () => {
	it('returns the defaults when nothing is saved', () => {
		expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
		expect(mergeSettings({})).toEqual(DEFAULT_SETTINGS);
	});

	it('returns a new object, not the defaults themselves', () => {
		const merged = mergeSettings(null);
		merged.attachmentsFolder = 'changed';
		expect(DEFAULT_SETTINGS.attachmentsFolder).toBe('attachments');
	});

	it('keeps valid saved values', () => {
		const saved = {
			attachmentsFolder: 'docs/attachments',
			handlePasteAndDrop: false,
			fileNamePattern: 'img-{n}',
			encodeSpaces: false,
			repairPaths: false,
			imageSizeStyle: 'ado',
			convertCallouts: false,
		};
		expect(mergeSettings(saved)).toEqual(saved);
	});

	it('fills in settings missing from older saved data', () => {
		expect(mergeSettings({ encodeSpaces: false })).toEqual({
			...DEFAULT_SETTINGS,
			encodeSpaces: false,
		});
	});

	it('falls back to the default when a value has the wrong type', () => {
		const merged = mergeSettings({
			attachmentsFolder: 42,
			handlePasteAndDrop: 'yes',
			fileNamePattern: null,
			encodeSpaces: 1,
			repairPaths: 'false',
		});
		expect(merged).toEqual(DEFAULT_SETTINGS);
	});

	it('falls back to the default for an unknown image size style', () => {
		expect(mergeSettings({ imageSizeStyle: 'html' }).imageSizeStyle).toBe('obsidian');
	});

	it('falls back to the default when a text setting is blank', () => {
		const merged = mergeSettings({ attachmentsFolder: '   ', fileNamePattern: '' });
		expect(merged.attachmentsFolder).toBe('attachments');
		expect(merged.fileNamePattern).toBe('{note}-{n}');
	});

	it('trims whitespace around text settings', () => {
		const merged = mergeSettings({ attachmentsFolder: ' images ', fileNamePattern: ' {note}-{n} ' });
		expect(merged.attachmentsFolder).toBe('images');
		expect(merged.fileNamePattern).toBe('{note}-{n}');
	});

	it('drops keys it does not know', () => {
		expect(mergeSettings({ oldSetting: true })).not.toHaveProperty('oldSetting');
	});

	it('returns the defaults when saved data is not an object', () => {
		expect(mergeSettings('nonsense')).toEqual(DEFAULT_SETTINGS);
		expect(mergeSettings([1, 2])).toEqual(DEFAULT_SETTINGS);
	});
});
