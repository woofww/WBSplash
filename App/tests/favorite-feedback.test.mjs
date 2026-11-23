import test from 'node:test';
import assert from 'node:assert/strict';
import {favoriteFeedback,stopFavoriteFeedback} from '../src/favorite-feedback.ts';
test('Motion favorite feedback cancels previous controls, cleans burst and honors reduced/background state',async()=>{
    const original={document:globalThis.document,matchMedia:globalThis.matchMedia,getComputedStyle:globalThis.getComputedStyle};
    const calls=[],elements=[];let mediaReduced=false;
    const element=()=>({dataset:{},style:{removeProperty(){}},children:[],setAttribute(){},append(...nodes){this.children.push(...nodes);},getBoundingClientRect:()=>({left:0,top:0,width:18,height:18}),remove(){this.removed=true;}});
    const icon=element(),button={...element(),querySelector:()=>icon};
    const run=(target,frames,options)=>{let resolve;const promise=new Promise(r=>{resolve=r;});const control={then:promise.then.bind(promise),cancel(){this.stopped=true;resolve();},finish:resolve};calls.push({target,frames,options,control});return control;};
    try {
        globalThis.document={hidden:false,documentElement:{dataset:{motion:'normal'}},createElement:()=>{const node=element();elements.push(node);return node;}};globalThis.matchMedia=()=>({matches:mediaReduced});globalThis.getComputedStyle=()=>({transform:'none'});
        favoriteFeedback(button,true,run);assert.equal(calls.length,8);assert.equal(icon.dataset.favoriteFeedback,'added');assert.equal(typeof calls[0].options.type,'function');assert.equal(button.children[0].children.length,7);
        const old=calls.map(call=>call.control),layer=button.children[0];favoriteFeedback(button,false,run);assert.ok(old.every(control=>control.stopped));assert.equal(layer.removed,true);assert.equal(icon.dataset.favoriteFeedback,'removed');
        await Promise.resolve();assert.equal(icon.dataset.favoriteFeedback,'removed');
        calls.at(-1).control.finish();await new Promise(resolve=>setImmediate(resolve));assert.equal(icon.dataset.favoriteFeedback,undefined);
        mediaReduced=true;const count=calls.length;favoriteFeedback(button,true,run);assert.equal(calls.length,count);
        mediaReduced=false;document.documentElement.dataset.motion='reduced';favoriteFeedback(button,true,run);assert.equal(calls.length,count);
        document.documentElement.dataset.motion='normal';document.hidden=true;favoriteFeedback(button,true,run);assert.equal(calls.length,count);
        document.hidden=false;assert.doesNotThrow(()=>favoriteFeedback(button,true,()=>{throw Error('unsupported animation');}));assert.equal(icon.dataset.favoriteFeedback,undefined);stopFavoriteFeedback(button);
    }finally{Object.assign(globalThis,original);}
});
