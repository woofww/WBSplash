import test from 'node:test';
import assert from 'node:assert/strict';
import { mountCollectionCovers } from '../src/collection-covers.ts';
test('legacy cover metadata waits for visibility, is bounded, and ignores closed-dialog results',async()=>{
    const original=globalThis.IntersectionObserver;let emit,disconnected=false;
    globalThis.IntersectionObserver=class{constructor(fn){emit=fn;}observe(){}unobserve(){}disconnect(){disconnected=true;}};
    const cards=Array.from({length:5},(_,i)=>({dataset:{group:String(i)}}));
    const root={querySelectorAll:()=>cards,contains:card=>cards.includes(card)};
    const requested=[],finish=[];let rendered=0;
    const dispose=mountCollectionCovers(root,id=>{requested.push(id);return new Promise(r=>finish.push(r));},()=>rendered++);
    try{
        assert.equal(requested.length,0);
        emit(cards.map(target=>({target,isIntersecting:true})));
        assert.equal(requested.length,3);
        emit([{target:cards[0],isIntersecting:true}]);assert.equal(requested.length,3);
        finish[0]('cover');await new Promise(r=>setImmediate(r));
        assert.equal(requested.length,4);assert.equal(rendered,1);
        dispose();finish.slice(1).forEach(fn=>fn('late'));
        await new Promise(r=>setImmediate(r));
        assert.equal(rendered,1);assert.equal(requested.length,4);assert.ok(disconnected);
    }finally{dispose();globalThis.IntersectionObserver=original;}
});
