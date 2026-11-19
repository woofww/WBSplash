import test from 'node:test';
import assert from 'node:assert/strict';
import { mountScrollLoading } from '../src/scroll-loading.ts';

test('scroll loading respects switch, concurrency, dialogs and error pause', async () => {
    const oldObserver = globalThis.IntersectionObserver, oldDocument = globalThis.document;
    let emit, enabled = false, ready = true, dialog = false, calls = 0, resolve, fail = false;
    globalThis.IntersectionObserver = class { constructor(fn) { emit = fn; } observe() {} disconnect() {} };
    globalThis.document = { querySelector: () => dialog };
    const loading = mountScrollLoading({}, () => enabled, () => ready, async () => { calls++; if (fail) throw Error('offline'); await new Promise(r => { resolve = r; }); });
    const tick = () => new Promise(r => setImmediate(r));
    try {
        emit([{ isIntersecting: true }]); assert.equal(calls, 0);
        enabled = true; loading.resume(); assert.equal(calls, 1);
        emit([{ isIntersecting: true }]); assert.equal(calls, 1);
        resolve(); await tick();
        dialog = true; emit([{ isIntersecting: true }]); assert.equal(calls, 1);
        dialog = false; ready = false; loading.resume(); assert.equal(calls, 1);
        ready = true; fail = true; loading.resume(); await tick(); assert.equal(calls, 2);
        emit([{ isIntersecting: true }]); assert.equal(calls, 2);
        fail = false; loading.resume(); assert.equal(calls, 3); resolve(); await tick();
        loading.pause(); emit([{ isIntersecting: true }]); assert.equal(calls, 3);
    } finally { loading.dispose(); globalThis.IntersectionObserver = oldObserver; globalThis.document = oldDocument; }
});
