import test from 'node:test';
import assert from 'node:assert/strict';
import {photoInfoRows} from '../src/photo-info.ts';
test('public shooting parameters use photographic units without inventing missing values',()=>{
    assert.deepEqual(photoInfoRows({camera:'Nikon Z 6',focalLength:35,aperture:1.8,exposureTime:'1/125',iso:200,location:'Kyoto'}),[['相机','Nikon Z 6'],['焦距','35 mm'],['光圈','f/1.8'],['快门','1/125 s'],['ISO','200'],['拍摄地','Kyoto']]);
    assert.deepEqual(photoInfoRows({}),[]);
    assert.deepEqual(photoInfoRows({camera:' ',iso:1.5,aperture:0,focalLength:NaN,exposureTime:'1/0'}),[]);
    assert.deepEqual(photoInfoRows({exposureTime:'0.008'}),[['快门','1/125 s']]);
    assert.deepEqual(photoInfoRows({exposureTime:'0.3'}),[['快门','≈ 1/3 s']]);
    assert.deepEqual(photoInfoRows({exposureTime:'2.5'}),[['快门','2.5 s']]);
});
