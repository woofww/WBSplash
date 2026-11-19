import test from 'node:test';
import assert from 'node:assert/strict';
import { mountLazyImages } from '../src/lazy-images.ts';

test('offscreen images make no request, concurrent loads are bounded and errors release slots', () => {
    let callback; let disconnected = false;
    const original = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
        constructor(fn, options) { callback = fn; assert.equal(options.rootMargin, '160px 0px'); }
        observe() {}
        disconnect() { disconnected = true; }
    };
    const images = Array.from({ length: 8 }, (_, i) => ({ dataset: { src: `https://images.unsplash.com/${i}` }, classList: { add() {} }, removeAttribute(name) { delete this[name]; } }));
    const cleanup = mountLazyImages({ querySelectorAll: () => images });
    try {
        assert.ok(images.every(image => !image.src));
        callback(images.map(target => ({ target, isIntersecting: true })));
        assert.equal(images.filter(image => image.src).length, 3);
        images[0].onload();
        cleanup.observe();
        assert.equal(images[0].dataset.imageState, 'loaded');
        assert.equal(images[0].src, images[0].dataset.src);
        assert.equal(images[3].dataset.imageState, 'loading');
        images[1].onerror();
        assert.equal(images[1].dataset.imageState, 'failed');
        assert.equal(images[1].src, undefined);
        assert.equal(images[4].dataset.imageState, 'loading');
        callback([{ target: images[5], isIntersecting: false }]);
        images[2].onload();
        assert.equal(images[5].src, undefined);
        assert.equal(images[6].dataset.imageState, 'loading');
        cleanup();
        assert.ok(disconnected);
        assert.ok(images.filter(image => image.dataset.imageState === 'loading').every(image => !image.src));
        callback([{ target: images[7], isIntersecting: true }]);
        assert.equal(images[7].src, undefined);
    } finally { cleanup(); globalThis.IntersectionObserver = original; }
});

test('image is revealed with descriptive alt only after decode completes', async () => {
    const original = globalThis.IntersectionObserver;
    let callback, decoded;
    globalThis.IntersectionObserver = class { constructor(fn) { callback = fn; } observe() {} disconnect() {} };
    const image = { dataset: { src: 'fixture', alt: '山间湖泊' }, alt: '', decode: () => new Promise(r => { decoded = r; }), removeAttribute() {}, classList: { add() {} } };
    const cleanup = mountLazyImages({ querySelectorAll: () => [image] });
    try {
        callback([{ target: image, isIntersecting: true }]);
        image.onload();
        assert.equal(image.dataset.imageState, 'loading');
        assert.equal(image.alt, '');
        decoded(); await new Promise(r => setImmediate(r));
        assert.equal(image.dataset.imageState, 'loaded');
        assert.equal(image.alt, '山间湖泊');
    } finally { cleanup(); globalThis.IntersectionObserver = original; }
});
