import releaseNotes from '../../Doc/Release-notes.md?raw';
import { releaseHighlights } from './release-notes';
import './roadmap.css';

export const roadmap = [
    {state:'待讨论', title:'从一张作品，继续发现', items:['摄影师作品与 Collection 内搜索。','有条件的随机发现，减少重复遇见。']},
    {state:'待讨论', title:'把喜欢的桌面留下来', items:['版本时光机：需要评估签名旧版回退与配置兼容。','壁纸使用历史与恢复上一张：需要验证系统能力。']},
] as const;

export const releaseHistory = [
    {version:'0.7.4',title:'风景会回应你。',description:'照片卡片随鼠标倾斜带光泽，预览可左右拖动切换，照片色彩晕染背景。'},
    {version:'0.7.3',title:'干净利落。',description:'关闭按钮不再自带蓝色焦点圈，鼠标打开弹窗时不再误亮键盘焦点指示。'},
    {version:'0.7.2',title:'稳住，慢慢看。',description:'设置等弹窗打开时背景图库不再跟着滚动，弹窗内部滚动到头不再穿透到背景。'},
    {version:'0.7.1',title:'看得清，才好用。',description:'修复 macOS 浅色模式下照片详情按钮与关闭按钮图标对比度不足的问题。'},
    {version:'0.7.0',title:'指尖所至，风景随行。',description:'全键盘浏览与首次引导、动效升级与低性能自适应、深色焦点改善，拖拽中调整窗口不再丢失手势。'},
    {version:'0.6.1',title:'桌面预览与 Intel Mac 支持。',description:'桌面预览新增浅色 / 深色系统主题切换，正式支持 Intel Mac（x86_64）构建与自动更新清单。'},
    {version:'0.6.0',title:'把喜欢的风景收藏起来。',description:'在线和本地照片本地收藏、收藏与发现动效反馈，以及设置页更新入口整理。'},
    {version:'0.5.0',title:'让每张照片，有迹可循。',description:'照片详情、公开拍摄信息与双平台桌面预览。'},
    {version:'0.4.2',title:'先看见，自然清晰。',description:'自动清晰预览、大窗口与图库自适应，以及图片展开与收回的衔接优化。'},
    {version:'0.4.1',title:'点开，风景就在。',description:'即时缩略图预览、拖动反馈与清晰图片替换协调。'},
] as const;

export function mountRoadmap(container: HTMLElement, version: string) {
    container.insertAdjacentHTML('beforeend','<button id="view-roadmap" class="update-link"><span><strong>更新记录与路线图</strong><small>回顾版本，了解待讨论的方向</small></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>');
    document.getElementById('app')!.insertAdjacentHTML('beforeend',`<dialog id="roadmap" class="sheet roadmap-sheet" aria-labelledby="roadmap-title">
      <div class="sheet-heading"><h2 id="roadmap-title">更新记录与路线图</h2><button id="close-roadmap" class="icon" aria-label="关闭路线图">×</button></div>
      <p class="roadmap-intro">风景在变，体验也在慢慢生长。</p>
      <section class="roadmap-feature" aria-labelledby="roadmap-feature-title">
        <span id="roadmap-current-version" class="roadmap-state"></span>
        <div class="field-note-art" aria-hidden="true"><svg viewBox="0 0 340 124" fill="none"><path class="field-mountain" d="m16 110 75-85 61 68 42-47 77 64Z"/><circle class="field-sun" cx="233" cy="30" r="12"/><path class="field-frame" d="M8 32V8h24m276 0h24v24M8 92v24h24m276 0h24V92M148 62h24m-12-12v24"/></svg><span>喜欢的风景<br><b>留在这里</b></span></div>
        <h3 id="roadmap-feature-title"></h3><p>围绕日常浏览与桌面预览继续打磨细节。</p>
        <ul id="next-release-highlights"></ul><p class="roadmap-note">收藏记录保存在本机；桌面预览仅模拟系统元素，不会更改真实桌面。</p>
      </section>
      <section aria-labelledby="roadmap-plans-title"><h3 id="roadmap-plans-title">接下来，待讨论</h3><p class="roadmap-note">以下仅为候选方向，尚未确定开发顺序或发布日期。</p><ol id="roadmap-plans" class="roadmap-plans"></ol></section>
      <section aria-labelledby="roadmap-history-title"><h3 id="roadmap-history-title">已经走过</h3><div id="roadmap-history"></div></section>
      <div class="roadmap-bottom"><button id="roadmap-done" class="primary">继续看风景</button></div></dialog>`);
    const dialog=document.getElementById('roadmap') as HTMLDialogElement;
    dialog.querySelector('#roadmap-current-version')!.textContent=`本版本 · ${version}`;
    dialog.querySelector('#roadmap-feature-title')!.textContent=releaseNotes.split(/\r?\n/)[0].split('｜')[1]?.trim() || '本次更新';
    for(const text of releaseHighlights(releaseNotes)){const li=document.createElement('li');li.textContent=text;dialog.querySelector('#next-release-highlights')!.append(li);}
    for(const entry of roadmap){
        const li=document.createElement('li'),state=document.createElement('span'),title=document.createElement('h4'),list=document.createElement('ul');
        state.className='roadmap-state';state.textContent=entry.state;title.textContent=entry.title;
        for(const text of entry.items){const item=document.createElement('li');item.textContent=text;list.append(item);}
        li.append(state,title,list);dialog.querySelector('#roadmap-plans')!.append(li);
    }
    for(const entry of releaseHistory){const detail=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');summary.textContent=`${entry.version}　${entry.title}`;text.textContent=entry.description;detail.append(summary,text);dialog.querySelector('#roadmap-history')!.append(detail);}
    document.getElementById('view-roadmap')!.onclick=()=>{if(!dialog.open)dialog.showModal();};
    document.getElementById('close-roadmap')!.onclick=()=>dialog.close();
    document.getElementById('roadmap-done')!.onclick=()=>dialog.close();
}
