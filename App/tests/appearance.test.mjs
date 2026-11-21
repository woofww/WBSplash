import test from 'node:test';
import assert from 'node:assert/strict';
import { materialStatus, mountAppearance } from '../src/appearance.ts';

test('material feedback distinguishes preference, system fallback and actual native material',()=>{
    for (const material of ['acrylic','liquid-glass','vibrancy']) assert.match(materialStatus({material}),/已启用/);
    assert.match(materialStatus({material:'solid',materialReason:'disabled'}),/已关闭/);
    assert.match(materialStatus({material:'solid',materialReason:'contrast'}),/高对比度/);
    assert.match(materialStatus({material:'solid',materialReason:'system-contrast'}),/系统对比度/);
    assert.match(materialStatus({material:'solid',materialReason:'system-transparency'}),/系统未开启/);
    assert.doesNotMatch(materialStatus({material:'solid'}),/已启用/);
});

test('stale theme responses cannot undo a newer choice and failed saves restore controls', async()=>{
    const oldDocument=globalThis.document;
    const modes=['system','light','dark'].map(value=>({value,checked:false,disabled:false}));
    const nodes=new Map(['preferences','appearance-glass','appearance-contrast','appearance-status','glass-hint'].map(id=>[id,{checked:false,disabled:false,textContent:'',querySelector:()=>({insertAdjacentHTML(){}})}]));
    const root={dataset:{},style:{setProperty(){}}};
    globalThis.document={documentElement:root,getElementById:id=>nodes.get(id),querySelectorAll:()=>modes};
    try {
        const apply=mountAppearance({setAppearance:async()=>{throw Error('disk unavailable');}});
        const latest={dark:true,accent:'#007aff',onAccent:'#fff',material:'solid',contrast:true,revision:4,preferences:{mode:'dark',glass:false,highContrast:true}};
        apply(latest);
        apply({...latest,dark:false,revision:3,preferences:{mode:'light',glass:true,highContrast:false}});
        assert.equal(root.dataset.theme,'dark');
        assert.equal(modes.find(mode=>mode.checked).value,'dark');
        const glass=nodes.get('appearance-glass');
        glass.checked=true;
        glass.onchange();
        assert.equal(glass.disabled,true);
        await new Promise(resolve=>setImmediate(resolve));
        assert.equal(glass.checked,false);
        assert.equal(glass.disabled,false);
        assert.match(nodes.get('appearance-status').textContent,/请重试/);
    } finally {globalThis.document=oldDocument;}
});

