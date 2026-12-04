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
    const motions=['system','full','compact'].map(value=>({value,checked:false,disabled:false}));
    const nodes=new Map(['preferences','appearance-glass','appearance-contrast','appearance-status','glass-hint'].map(id=>[id,{checked:false,disabled:false,textContent:'',querySelector:()=>({insertAdjacentHTML(){}})}]));
    const root={dataset:{},style:{setProperty(){}}};
    globalThis.document={documentElement:root,getElementById:id=>nodes.get(id),querySelectorAll:sel=>sel.includes('motion')?motions:modes};
    try {
        const apply=mountAppearance({setAppearance:async()=>{throw Error('disk unavailable');}});
        const latest={dark:true,accent:'#007aff',onAccent:'#fff',material:'solid',contrast:true,revision:4,preferences:{mode:'dark',glass:false,highContrast:true}};
        apply(latest);
        apply({...latest,dark:false,revision:3,preferences:{mode:'light',glass:true,highContrast:false}});
        assert.equal(root.dataset.theme,'dark');
        assert.equal(modes.find(mode=>mode.checked).value,'dark');
        assert.equal(motions.find(motion=>motion.checked).value,'system');
        assert.equal(root.dataset.motionPreference,'system');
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

test('theme color motion starts only for accepted changes and retargets without queuing',()=>{
    const old={document:globalThis.document,matchMedia:globalThis.matchMedia,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
    const modes=['system','light','dark'].map(value=>({value,checked:false,disabled:false}));
    const nodes=new Map(['preferences','appearance-glass','appearance-contrast','appearance-status','glass-hint'].map(id=>[id,{querySelector:()=>({insertAdjacentHTML(){}})}]));
    const root={dataset:{},style:{setProperty(){}}},timers=new Map();let next=0,forced=false,mediaReduced=false,contrastMore=false;
    globalThis.document={documentElement:root,hidden:false,getElementById:id=>nodes.get(id),querySelectorAll:sel=>sel.includes('motion')?['system','full','compact'].map(value=>({value,checked:false,disabled:false})):modes};
    globalThis.matchMedia=query=>({matches:query.includes('forced-colors')?forced:query.includes('prefers-contrast')?contrastMore:mediaReduced});
    globalThis.setTimeout=fn=>{timers.set(++next,fn);return next;};globalThis.clearTimeout=id=>timers.delete(id);
    const base={dark:false,accent:'#007aff',onAccent:'#fff',reducedMotion:false,contrast:false,material:'solid',revision:1};
    try{
        const apply=mountAppearance({setAppearance:async()=>base});
        apply(base);assert.equal(root.dataset.themeTransition,undefined,'first paint is immediate');
        apply({...base,dark:true,revision:2});assert.equal(root.dataset.themeTransition,'true');assert.equal(timers.size,1);
        apply({...base,dark:true,revision:2});assert.equal(timers.size,1);assert.equal(next,1,'native echo does not restart motion');
        apply(base);assert.equal(root.dataset.theme,'dark');assert.equal(root.dataset.themeTransition,'true','stale response cannot interrupt motion');
        apply({...base,revision:3});assert.equal(root.dataset.theme,'light');assert.equal(timers.size,1,'reverse replaces the previous cleanup');
        [...timers.values()][0]();timers.clear();assert.equal(root.dataset.themeTransition,undefined);
        apply({...base,dark:true,revision:4});apply({...base,dark:true,reducedMotion:true,revision:5});
        assert.equal(root.dataset.themeTransition,undefined);assert.equal(timers.size,0,'accessibility change interrupts active motion');
        apply({...base,revision:6});assert.equal(root.dataset.themeTransition,undefined,'leaving reduced motion does not animate the same change');
        apply({...base,dark:true,contrast:true,revision:7});assert.equal(root.dataset.themeTransition,undefined);
        document.hidden=true;apply({...base,revision:8});assert.equal(root.dataset.themeTransition,undefined);document.hidden=false;
        forced=true;apply({...base,dark:true,revision:9});assert.equal(root.dataset.themeTransition,undefined);forced=false;
        mediaReduced=true;apply({...base,revision:10});assert.equal(root.dataset.themeTransition,undefined);
        mediaReduced=false;contrastMore=true;apply({...base,dark:true,revision:11});assert.equal(root.dataset.themeTransition,undefined,'system increased contrast bypasses motion too');
    }finally{Object.assign(globalThis,old);}
});

