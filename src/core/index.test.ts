import { describe, expect, it } from 'vitest';
import { toForwardSlashes } from './index';

describe('toForwardSlashes', () => {
	it('converts backslashes to forward slashes', () => {
		expect(toForwardSlashes('Guides\\Network\\VLANs.md')).toBe('Guides/Network/VLANs.md');
	});

	it('leaves forward-slash paths unchanged', () => {
		expect(toForwardSlashes('attachments/shot.png')).toBe('attachments/shot.png');
	});
});
