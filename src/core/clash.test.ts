import { describe, expect, it } from 'vitest';
import { handlesAllAttachments, isPluginEnabled, pasteImageRenameClashes, PASTE_IMAGE_RENAME_ID } from './clash';

const ENABLED = JSON.stringify(['hot-reload', 'ado-wiki-converter', PASTE_IMAGE_RENAME_ID]);
const NOT_ENABLED = JSON.stringify(['hot-reload', 'ado-wiki-converter']);
const ALL_ON = JSON.stringify({ imageNamePattern: '{{fileName}}', handleAllAttachments: true });
const ALL_OFF = JSON.stringify({ imageNamePattern: '{{fileName}}', handleAllAttachments: false });

describe('isPluginEnabled', () => {
	it('finds an id in the enabled list', () => {
		expect(isPluginEnabled(ENABLED, PASTE_IMAGE_RENAME_ID)).toBe(true);
		expect(isPluginEnabled(NOT_ENABLED, PASTE_IMAGE_RENAME_ID)).toBe(false);
	});
	it('is false for a missing, empty or broken file', () => {
		expect(isPluginEnabled(null, PASTE_IMAGE_RENAME_ID)).toBe(false);
		expect(isPluginEnabled('', PASTE_IMAGE_RENAME_ID)).toBe(false);
		expect(isPluginEnabled('[not json', PASTE_IMAGE_RENAME_ID)).toBe(false);
		expect(isPluginEnabled('{"a":1}', PASTE_IMAGE_RENAME_ID)).toBe(false);
	});
});

describe('handlesAllAttachments', () => {
	it('reads the setting', () => {
		expect(handlesAllAttachments(ALL_ON)).toBe(true);
		expect(handlesAllAttachments(ALL_OFF)).toBe(false);
	});
	it('is false when the setting was never saved or the file is unreadable', () => {
		expect(handlesAllAttachments(null)).toBe(false);
		expect(handlesAllAttachments('{}')).toBe(false);
		expect(handlesAllAttachments('{"handleAllAttachments":"yes"}')).toBe(false);
		expect(handlesAllAttachments('not json')).toBe(false);
		expect(handlesAllAttachments('[true]')).toBe(false);
	});
});

describe('pasteImageRenameClashes', () => {
	it('clashes only when enabled with "Handle all attachments" on', () => {
		expect(pasteImageRenameClashes(ENABLED, ALL_ON)).toBe(true);
		expect(pasteImageRenameClashes(ENABLED, ALL_OFF)).toBe(false);
		expect(pasteImageRenameClashes(NOT_ENABLED, ALL_ON)).toBe(false);
		expect(pasteImageRenameClashes(null, null)).toBe(false);
	});
});
