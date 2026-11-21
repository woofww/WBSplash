import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverySelection, safeCollectionCover } from '../src/discovery.ts';
test('theme, color and orientation remain independent validated filters',()=>{
    const selected=discoverySelection('landscape','blue','portrait');
    assert.equal(selected.query,'landscape nature');
    assert.deepEqual(selected.filters,{color:'blue',orientation:'portrait'});
    assert.equal(selected.title,'风景 · 蓝 · 竖屏');
    assert.deepEqual(discoverySelection('coast','','').filters,{color:'',orientation:''});
    for(const args of [['x','',''],['coast','javascript:',''],['coast','','landscape&url=bad']])assert.throws(()=>discoverySelection(...args));
});
test('legacy or broken covers have a safe placeholder without foreign URL requests',()=>{
    for(const source of [undefined,'','javascript:alert(1)','https://evil.test/image','http://images.unsplash.com/a','https://images.unsplash.com:8443/a','https://user:pass@images.unsplash.com/a'])assert.equal(safeCollectionCover(source),'');
    assert.equal(safeCollectionCover('https://images.unsplash.com/a?ixid=tracking'),'https://images.unsplash.com/a?ixid=tracking');
});
