import test from 'node:test';
import assert from 'node:assert/strict';
import {createFavorites} from '../src/favorites.ts';
test('favorite writes serialize, deduplicate pending clicks and leave confirmed state on failure',async()=>{
    let finish;const writes=[];let fail=false;
    const store=createFavorites({favoriteIds:async()=>[],setFavorite:async(photo,on)=>{writes.push([photo.id,on]);if(fail)throw Error('disk');return new Promise(resolve=>{finish=()=>resolve(on?[photo.id]:[]);});}},()=>{});
    await store.ready;
    const first=store.toggle({id:'a'});await Promise.resolve();
    assert.equal(store.busy('a'),true);assert.equal(store.has('a'),false);
    assert.equal(await store.toggle({id:'a'}),undefined);
    finish();assert.equal(await first,true);assert.equal(store.has('a'),true);
    fail=true;await assert.rejects(store.toggle({id:'a'}),/disk/);assert.equal(store.has('a'),true);assert.equal(store.busy('a'),false);
    assert.deepEqual(writes,[['a',true],['a',false]]);
});
test('old ID refresh cannot undo a completed favorite and read errors can recover',async()=>{
    let reads=0,finishRefresh;
    const store=createFavorites({favoriteIds:async()=>{if(++reads===1)return [];return new Promise(resolve=>{finishRefresh=resolve;});},setFavorite:async()=>['a']},()=>{});
    await store.ready;const refresh=store.refresh();await Promise.resolve();await store.toggle({id:'a'});finishRefresh([]);await refresh;assert.equal(store.has('a'),true);
    let broken=true;const recovering=createFavorites({favoriteIds:async()=>{if(broken)throw Error('bad json');return [];},setFavorite:async()=>['b']},()=>{});
    await assert.rejects(recovering.ready,/bad json/);assert.equal(recovering.busy('b'),true);broken=false;await recovering.refresh();assert.equal(await recovering.toggle({id:'b'}),true);
});
test('late initial IDs cannot undo a later refresh and successful write',async()=>{
    let first;let calls=0;
    const store=createFavorites({favoriteIds:async()=>{if(++calls===1)return new Promise(resolve=>{first=resolve;});return [];},setFavorite:async()=>['a']},()=>{});
    await store.refresh();await store.toggle({id:'a'});assert.equal(store.has('a'),true);first([]);await store.ready;assert.equal(store.has('a'),true);
});
