import test from 'node:test';
import assert from 'node:assert/strict';
import { mountHoverPreview } from '../src/hover-preview.ts';

test('unsupported WebViews keep ordinary gallery initialization working', () => {
    const original = {element:globalThis.HTMLElement,css:globalThis.CSS};
    try {
        globalThis.HTMLElement = class {};
        assert.doesNotThrow(()=>mountHoverPreview({})());
        globalThis.HTMLElement.prototype.showPopover=()=>{};
        globalThis.CSS={supports:()=>false};
        assert.doesNotThrow(()=>mountHoverPreview({})());
    } finally {
        if (original.element===undefined) delete globalThis.HTMLElement; else globalThis.HTMLElement=original.element;
        if (original.css===undefined) delete globalThis.CSS; else globalThis.CSS=original.css;
    }
});
