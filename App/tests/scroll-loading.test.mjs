import test from 'node:test';
import assert from 'node:assert/strict';
import { mountScrollLoading } from '../src/scroll-loading.ts';

test('scroll loading respects switch, concurrency, dialogs and error pause', async () => {
    const oldObserver = globalThis.IntersectionObserver, oldDocument = globalThis.document, oldWindow=globalThis.window;
    let emit, enabled = false, ready = true, dialog = false, calls = 0, resolve, fail = false;
    globalThis.IntersectionObserver = class { constructor(fn) { emit = fn; } observe() {} disconnect() {} };
    globalThis.document = { querySelector: () => dialog };
    globalThis.window={innerHeight:700,addEventListener(){},removeEventListener(){}};
    const target={getBoundingClientRect:()=>({top:500,bottom:540}),getClientRects:()=>[{}]};
    const loading = mountScrollLoading(target, () => enabled, () => ready, async () => { calls++; if (fail) throw Error('offline'); await new Promise(r => { resolve = r; }); });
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
    } finally { loading.dispose(); globalThis.IntersectionObserver = oldObserver; globalThis.document = oldDocument;globalThis.window=oldWindow; }
});

test('fills a large viewport in serial pages, rechecks on resize and stops without layout progress',async()=>{
    const oldObserver=globalThis.IntersectionObserver,oldDocument=globalThis.document,oldWindow=globalThis.window;
    let emit,resize,top=250,calls=0,inFlight=0,maxInFlight=0,advance=true,visible=true,pagesPerRow=1;
    globalThis.IntersectionObserver=class{constructor(fn){emit=fn;}observe(){}disconnect(){}};
    globalThis.document={querySelector:()=>false};
    globalThis.window={innerHeight:900,addEventListener(type,fn){resize=fn;},removeEventListener(type,fn){assert.equal(fn,resize);resize=undefined;}};
    const target={getBoundingClientRect:()=>({top,bottom:top+40}),getClientRects:()=>visible?[{}]:[]};
    const loader=mountScrollLoading(target,()=>true,()=>true,async()=>{calls++;inFlight++;maxInFlight=Math.max(maxInFlight,inFlight);await Promise.resolve();if(advance && calls%pagesPerRow===0)top+=300;inFlight--;return advance;});
    const tick=()=>new Promise(resolve=>setImmediate(resolve));
    try{
        emit([{isIntersecting:true}]);loader.check();await tick();
        assert.equal(calls,3);assert.equal(maxInFlight,1);assert.equal(top,1150);
        window.innerHeight=1500;resize();await tick();assert.equal(calls,5);assert.equal(top,1750);
        advance=false;window.innerHeight=2000;resize();await tick();assert.equal(calls,6,'duplicate or stale pages cannot spin in a fill loop');
        visible=false;loader.check();await tick();assert.equal(calls,6,'hidden pagination does not fetch');
        visible=true;top=250;calls=0;advance=true;pagesPerRow=3;window.innerHeight=900;loader.check();await tick();
        assert.equal(calls,9,'an ultra-wide row may require several successful pages before its height grows');
        loader.dispose();loader.check();await tick();assert.equal(calls,9);assert.equal(resize,undefined);
    }finally{loader.dispose();globalThis.IntersectionObserver=oldObserver;globalThis.document=oldDocument;globalThis.window=oldWindow;}
});
