import test from 'node:test';
import assert from 'node:assert/strict';
import { displayImage } from '../src/display-image.ts';

test('data saving caps display sizes and keeps Unsplash tracking parameters', () => {
    const original = 'https://images.unsplash.com/photo-test?w=1080&ixid=tracking&fit=max';
    const small = new URL(displayImage(original, false, true));
    assert.equal(small.searchParams.get('w'), '480');
    assert.equal(small.searchParams.get('q'), '60');
    assert.equal(small.searchParams.get('ixid'), 'tracking');
    assert.equal(new URL(displayImage(original, true, true)).searchParams.get('w'), '1280');
    assert.equal(displayImage(original, false, false), original);
    assert.equal(displayImage('asset://local/image', false, true), 'asset://local/image');
});
