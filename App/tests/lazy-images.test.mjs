import test from 'node:test';
import assert from 'node:assert/strict';
import { mountLazyImages } from '../src/lazy-images.ts';

test('gallery replacement releases removed loads and ignores their late callbacks', () => {
    const original = globalThis.IntersectionObserver;
    let emit;
    const detached = [];
    globalThis.IntersectionObserver = class { constructor(fn) {emit=fn;} observe() {} unobserve(image) {detached.push(image);} disconnect() {} };
    const images = Array.from({length:4},(_,i)=>({dataset:{src:'fixture-'+i},classList:{add(){}},removeAttribute(name){delete this[name];}}));
    const attached = new Set(images);
    const root = {querySelectorAll:()=>[...attached],contains:image=>attached.has(image)};
    const loader = mountLazyImages(root);
    try {
        emit(images.map(target=>({target,isIntersecting:true})));
        const lateLoad=images[0].onload;
        attached.delete(images[0]); loader.observe();
        assert.equal(images[0].src,undefined);
        assert.ok(detached.includes(images[0]));
        assert.equal(images[3].dataset.imageState,'loading');
        lateLoad();
        assert.notEqual(images[0].dataset.imageState,'loaded');
        emit([{target:images[0],isIntersecting:true}]);
        assert.equal(images[0].src,undefined);
    } finally {loader();globalThis.IntersectionObserver=original;}
});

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

test('manual retry shares the concurrency limit and ignores decode from a timed-out attempt', async () => {
    const originals = {observer:globalThis.IntersectionObserver,set:globalThis.setTimeout,clear:globalThis.clearTimeout};
    let emit; const timers = [], decoders = [];
    globalThis.IntersectionObserver = class {constructor(fn) {emit=fn;} observe() {} disconnect() {}};
    globalThis.setTimeout = fn => {timers.push(fn);return timers.length;};
    globalThis.clearTimeout = () => {};
    const images = Array.from({length:4}, (_,i) => ({dataset:{src:'fixture-'+i},alt:'',classList:{add(){},remove(){}},removeAttribute(name){delete this[name];}}));
    images[0].decode = () => new Promise(resolve => decoders.push(resolve));
    const cleanup = mountLazyImages({querySelectorAll:()=>images,contains:image=>images.includes(image)});
    try {
        emit(images.map(target=>({target,isIntersecting:true})));
        images[0].onload();
        timers[0]();
        assert.equal(images[0].dataset.imageState,'failed');
        assert.ok(cleanup.retry(images[0]));
        assert.equal(images[0].dataset.imageState,'pending');
        assert.equal(cleanup.retry(images[0]),false);
        assert.equal(images.filter(image=>image.dataset.imageState==='loading').length,3);
        images[1].onload();
        assert.equal(images[0].dataset.imageState,'loading');
        decoders[0](); await new Promise(r=>setImmediate(r));
        assert.equal(images[0].dataset.imageState,'loading');
        images[0].onload(); decoders[1](); await new Promise(r=>setImmediate(r));
        assert.equal(images[0].dataset.imageState,'loaded');
        cleanup(); assert.equal(cleanup.retry(images[0]),false);
    } finally {cleanup();globalThis.IntersectionObserver=originals.observer;globalThis.setTimeout=originals.set;globalThis.clearTimeout=originals.clear;}
});
