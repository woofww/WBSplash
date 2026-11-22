import test from 'node:test';
import assert from 'node:assert/strict';
import { displayImage } from '../src/display-image.ts';

test('data saving caps display sizes and keeps Unsplash tracking parameters', () => {
    const original = 'https://images.unsplash.com/photo-test?w=1080&ixid=tracking&fit=max';
    const small = new URL(displayImage(original, false, true));
    assert.equal(small.searchParams.get('w'), '480');
    assert.equal(small.searchParams.get('q'), '60');
    assert.equal(small.searchParams.get('ixid'), 'tracking');
    assert.equal(new URL(displayImage(original, true, true)).searchParams.get('w'), '1280');
    assert.equal(displayImage(original, false, false), original);
    assert.equal(displayImage('asset://local/image', false, true), 'asset://local/image');
});

test('automatic preview selects bounded physical pixels without requesting the original',()=>{
    const source='https://images.unsplash.com/photo-test?w=6000&h=4000&dpr=3&ixid=keep&ixlib=keep';
    for(const [width,expected] of [[700,960],[1280,1280],[1500,1600],[1800,1920],[2700,3200],[3500,3840],[9000,3840],[NaN,1280],[-1,1280]]){
        const url=new URL(displayImage(source,true,false,width));
        assert.equal(url.searchParams.get('w'),String(expected));
        assert.equal(url.searchParams.get('q'),'80');
        assert.equal(url.searchParams.get('dpr'),'1');
        assert.equal(url.searchParams.get('auto'),'format');
        assert.equal(url.searchParams.has('h'),false);
        assert.equal(url.searchParams.get('ixid'),'keep');
        assert.equal(url.searchParams.get('ixlib'),'keep');
    }
    assert.equal(displayImage('https://example.com/image',true,false,1500),'https://example.com/image');
});
