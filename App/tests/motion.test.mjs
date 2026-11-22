import test from 'node:test';
import assert from 'node:assert/strict';
import { imageMorph, previewFrame } from '../src/motion.ts';

test('preview fills the available window proportionally and stays clear of controls',()=>{
    for(const [viewWidth,viewHeight] of [[640,480],[960,680],[1920,1080],[3840,2160]]){
        const controlsTop=viewHeight-130;
        for(const ratio of [1.5,.6,1,3]){
            const frame=previewFrame(viewWidth,controlsTop,ratio);
            assert.ok(frame.left>=24 && frame.left+frame.width<=viewWidth-24+.001);
            assert.ok(frame.top>=52 && frame.top+frame.height<=controlsTop-20+.001);
            assert.ok(Math.abs(frame.width/frame.height-ratio)<.00001);
        }
    }
    assert.ok(previewFrame(1920,950,1.5).width>1200,'maximized landscape is no longer capped at 860px');
    assert.ok(previewFrame(3840,2030,1.5).width>2800);
    assert.equal(previewFrame(960,550,NaN).width/previewFrame(960,550,NaN).height,1.5);
});

test('photo morph preserves its aspect ratio and crops exactly to the gallery frame',()=>{
    const thumbnail={left:20,top:100,width:300,height:187.5};
    for(const full of [
        {left:100,top:50,width:800,height:500},
        {left:300,top:50,width:280,height:500},
        {left:150,top:50,width:500,height:500},
    ]){
        const pose=imageMorph(thumbnail,full);
        const [,x,y,scale]=pose.transform.match(/translate\(([^p]+)px, ([^p]+)px\) scale\(([^,)]+)\)/).map((value,index)=>index?Number(value):value);
        const [,cropY,cropX]=pose.clipPath.match(/inset\(([^%]+)% ([^%]+)%\)/).map((value,index)=>index?Number(value)/100:value);
        const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.00001,`${actual} versus ${expected}`);
        near(full.left+x+full.width*cropX*scale,thumbnail.left);
        near(full.top+y+full.height*cropY*scale,thumbnail.top);
        near(full.width*(1-2*cropX)*scale,thumbnail.width);
        near(full.height*(1-2*cropY)*scale,thumbnail.height);
    }
});

test('matching and zero-size frames have a safe identity pose',()=>{
    const full={left:100,top:50,width:800,height:500};
    assert.deepEqual(imageMorph(full,full),{transform:'translate(0px, 0px) scale(1)',clipPath:'inset(0% 0%)'});
    for(const frame of [{...full,width:0},{...full,height:0}]){
        assert.deepEqual(imageMorph(full,frame),{transform:'none',clipPath:'inset(0% 0%)'});
        assert.deepEqual(imageMorph(frame,full),{transform:'none',clipPath:'inset(0% 0%)'});
    }
});
