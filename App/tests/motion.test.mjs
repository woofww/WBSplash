import test from 'node:test';
import assert from 'node:assert/strict';
import { imageTransform } from '../src/motion.ts';

test('photo FLIP maps a thumbnail to the full frame using transforms only', () => {
    const full = { left: 100, top: 50, width: 800, height: 500 };
    assert.equal(imageTransform({ left: 20, top: 100, width: 240, height: 150 }, full), 'translate(-80px, 50px) scale(0.3, 0.3)');
    assert.equal(imageTransform(full, full), 'translate(0px, 0px) scale(1, 1)');
    assert.equal(imageTransform(full, { ...full, width: 0 }), 'none');
});
