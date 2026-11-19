import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const project=resolve(root,'Designs/WBSplash/project');
function load(file){
  const html=readFileSync(resolve(project,file),'utf8');
  const script=html.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
  let pending;
  const context=vm.createContext({React:{createRef:()=>({current:null})},DCLogic:class {setState(value,callback){this.state={...this.state,...value};callback?.();}},setTimeout:fn=>{pending=fn;return 1;},clearTimeout:()=>{pending=undefined;},window:{matchMedia:()=>({matches:true}),innerWidth:1440,innerHeight:960}});
  vm.runInContext(script+';globalThis.Instance=Component;',context);
  return {instance:new context.Instance(),context,flush:()=>pending?.()};
}
test('all artboards and prototype destinations exist',()=>{
  const canvas=JSON.parse(readFileSync(resolve(project,'canvas.json'),'utf8'));
  for(const file of canvas.order){assert.ok(existsSync(resolve(project,file)));const source=readFileSync(resolve(project,file),'utf8');for(const match of source.matchAll(/href="([\w.-]+\.dc\.html)"/g))assert.ok(existsSync(resolve(project,match[1])));}
});
test('photo fits landscape, portrait and small windows without losing aspect ratio',()=>{
  const {context}=load('Desktop.dc.html');
  for(const [w,h] of [[1440,960],[800,600],[390,844]])for(const ratio of [.5,1,1.5,16/9,3]){const f=context.fitPhoto(w,h,ratio);assert.ok(f.width>0&&f.height>0);assert.ok(f.left>=0&&f.top>=0);assert.ok(f.left+f.width<=w);assert.ok(f.top+f.height<=h-100);assert.ok(Math.abs(f.width/f.height-ratio)<1e-8);}
});
test('each card selects its corresponding photo and navigation stops at endpoints',()=>{
  const {instance}=load('Desktop.dc.html');
  const cards=instance.renderVals().photos;
  cards.forEach((card,index)=>{let selected;instance.open=(id)=>{selected=id;};card.open({});assert.equal(selected,index);});
  instance.state.selected=0;instance.move(-1);assert.equal(instance.state.selected,0);instance.move(100);assert.equal(instance.state.selected,instance.items.length-1);instance.closing=true;instance.move(-1);assert.equal(instance.state.selected,instance.items.length-1);
});
test('reduced motion bypasses animation and closing restores focus',async()=>{
  const {instance}=load('Desktop.dc.html');let focused=false;
  instance.state.selected=0;instance.zoomImage.current={animate(){throw Error('must not animate');}};instance.originButton={focus(){focused=true;}};
  await instance.close();assert.equal(instance.state.selected,-1);assert.ok(focused);
});
test('cache success, empty, busy and partial failure remain distinct',()=>{
  const {instance,flush}=load('Cache.dc.html');assert.equal(instance.renderVals().size,'128.6');instance.clear();assert.equal(instance.renderVals().disabled,true);flush();assert.equal(instance.renderVals().size,'0');assert.equal(instance.renderVals().disabled,true);
  instance.setState({scenario:'partial',phase:'ready'});instance.clear();flush();assert.equal(instance.renderVals().size,'8.6');assert.equal(instance.renderVals().button,'重试清理');
  instance.setState({scenario:'empty',phase:'ready'});assert.equal(instance.renderVals().disabled,true);
  instance.setState({scenario:'error',phase:'ready'});instance.clear();flush();assert.equal(instance.renderVals().size,'—');assert.match(instance.renderVals().message,/未删除任何文件/);
});
test('resizing recalculates the selected photo and cancels the stale animation',()=>{
  const {instance,context}=load('Desktop.dc.html');let canceled=0;
  instance.state.selected=0;instance.zoomImage.current={naturalWidth:6000,naturalHeight:4000};instance.animation={cancel(){canceled++;}};
  context.window.innerWidth=800;context.window.innerHeight=600;instance.resize();
  assert.equal(canceled,1);assert.ok(instance.state.frame.width<=736);assert.equal(instance.state.frame.width/instance.state.frame.height,1.5);
  instance.state.selected=-1;instance.resize();assert.equal(canceled,1);
});
test('flipping updates the return thumbnail and normal-motion animation uses it',async()=>{
  const {instance,context}=load('Desktop.dc.html');
  const rect={left:100,top:150,width:300,height:200};const target={isConnected:true,querySelector:()=>({getBoundingClientRect:()=>rect})};
  instance.cards[1].current=target;instance.state.selected=0;instance.move(1);assert.equal(instance.originButton,target);
  context.window.matchMedia=()=>({matches:false});instance.state.frame={left:200,top:72,width:900,height:600};
  let frames,options;instance.zoomImage.current={animate(f,o){frames=f;options=o;return {finished:Promise.resolve(),cancel(){}};}};
  await instance.animate(true);assert.equal(frames[1].left,'100px');assert.equal(frames[1].width,'300px');assert.equal(options.duration,240);assert.equal(options.fill,'forwards');
});
test('unmount removes resize handling and prevents late close updates',async()=>{
  const {instance,context}=load('Desktop.dc.html');let listener,removed;
  context.window.addEventListener=(event,fn)=>{assert.equal(event,'resize');listener=fn;};context.window.removeEventListener=(event,fn)=>{removed=fn;};
  instance.componentDidMount();assert.equal(listener,instance.resize);
  let complete;instance.animate=()=>new Promise(resolve=>{complete=resolve;});instance.state.selected=0;const closing=instance.close();instance.componentWillUnmount();complete();await closing;
  assert.equal(removed,listener);assert.equal(instance.state.selected,0);
});
test('cache navigation returns to the current desktop design',()=>{
  const cache=readFileSync(resolve(project,'Cache.dc.html'),'utf8');assert.ok(!cache.includes('Main.dc.html'));assert.match(cache,/href="Desktop.dc.html"/);
});
test('curated gallery contains six distinct photos and each can be previewed',()=>{
  const {instance}=load('Desktop.dc.html');const photos=instance.renderVals().photos;
  assert.equal(photos.length,6);assert.equal(new Set(photos.map(p=>p.src)).size,6);
  for(let i=0;i<photos.length;i++){instance.state.selected=-1;const image={naturalWidth:1600,naturalHeight:900,getBoundingClientRect:()=>({left:0,top:0,width:300,height:200})};photos[i].open({currentTarget:{querySelector:()=>image}});assert.equal(instance.renderVals().selected.src,photos[i].src);}
});
test('large windows keep the preview bounded instead of stretching across the screen',()=>{
  const {context}=load('Desktop.dc.html');const frame=context.fitPhoto(2560,1440,16/9);
  assert.ok(frame.width<=900);assert.ok(frame.left>=800);
});

