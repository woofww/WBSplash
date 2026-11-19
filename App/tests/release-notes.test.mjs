import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseHighlights } from '../src/release-notes.ts';
test('release card uses bullet highlights only and preserves text for safe rendering', () => {
    assert.deepEqual(releaseHighlights('# 0.2.1\r\n\r\n- 搜索更清晰\r\n- <img onerror=bad>\r\n\r\n下载说明'), ['搜索更清晰', '<img onerror=bad>']);
    assert.deepEqual(releaseHighlights(''), []);
});
