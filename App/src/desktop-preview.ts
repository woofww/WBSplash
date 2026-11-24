import './desktop-preview.css';
export function mountDesktopPreview(read:()=>{src:string;title:string}|undefined) {
    document.querySelector('.photo-actions')!.insertAdjacentHTML('afterbegin','<button id="desktop-preview-button" class="quiet">桌面预览</button>');
    document.getElementById('app')!.insertAdjacentHTML('beforeend',`<dialog id="desktop-preview" class="sheet desktop-preview-sheet" aria-labelledby="desktop-preview-title">
      <div class="sheet-heading"><h2 id="desktop-preview-title">桌面预览</h2><button id="close-desktop-preview" class="icon" aria-label="关闭桌面预览">×</button></div>
      <p>看看这张照片成为桌面后的样子。</p>
      <div class="desktop-preview-controls"><fieldset class="desktop-preview-options"><legend>模拟系统</legend><label><input type="radio" name="preview-system" value="windows">Windows 11</label><label><input type="radio" name="preview-system" value="macos">macOS · Liquid Glass</label></fieldset><fieldset class="desktop-preview-options"><legend>系统主题</legend><label><input type="radio" name="preview-theme" value="light">浅色</label><label><input type="radio" name="preview-theme" value="dark">深色</label></fieldset></div>
      <div class="desktop-stage-area"><div id="desktop-stage" class="desktop-stage" data-system="windows" data-theme="light" data-fit="cover"><img id="desktop-wallpaper" alt=""><div class="sim-files" aria-hidden="true"><span></span><span></span><span></span></div><div class="sim-menu" aria-hidden="true"><span>●</span><span>Finder</span><span>文件</span><span>编辑</span><span class="sim-menu-end">•••</span></div><div class="sim-bar" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div></div>
      <div class="desktop-preview-bottom"><span id="desktop-preview-size" class="hint"></span><fieldset class="desktop-preview-options"><legend>图片适配</legend><label><input type="radio" name="preview-fit" value="cover" checked>填充</label><label><input type="radio" name="preview-fit" value="contain">适应</label></fieldset></div>
      <p class="hint">示意图标与系统栏仅用于观察画面遮挡；实际效果取决于系统设置。此操作不会更改桌面。</p></dialog>`);
    const dialog=document.getElementById('desktop-preview') as HTMLDialogElement,stage=document.getElementById('desktop-stage')!,image=document.getElementById('desktop-wallpaper') as HTMLImageElement;
    const systemInputs=dialog.querySelectorAll<HTMLInputElement>('[name=preview-system]');
    const themeInputs=dialog.querySelectorAll<HTMLInputElement>('[name=preview-theme]');
    const layout=()=>{
        if(!dialog.open)return;
        const width=screen.width||innerWidth,height=screen.height||innerHeight,area=stage.parentElement!;
        const displayedWidth=Math.min(area.clientWidth,area.clientHeight*width/height);
        stage.style.width=`${displayedWidth}px`;stage.style.height=`${displayedWidth*height/width}px`;
        stage.style.aspectRatio=`${width} / ${height}`;
        document.getElementById('desktop-preview-size')!.textContent=`当前显示器比例 ${width} : ${height}`;
    };
    window.addEventListener('resize',layout);
    const initial=document.documentElement.dataset.platform==='macos'?'macos':'windows';
    for(const input of systemInputs){input.checked=input.value===initial;input.onchange=()=>{if(input.checked)stage.dataset.system=input.value;};}
    stage.dataset.system=initial;
    const initialTheme=document.documentElement.dataset.theme==='dark'?'dark':'light';
    for(const input of themeInputs){input.checked=input.value===initialTheme;input.onchange=()=>{if(input.checked)stage.dataset.theme=input.value;};}
    stage.dataset.theme=initialTheme;
    for(const input of dialog.querySelectorAll<HTMLInputElement>('[name=preview-fit]'))input.onchange=()=>{if(input.checked)stage.dataset.fit=input.value;};
    document.getElementById('desktop-preview-button')!.onclick=()=>{
        const photo=read();if(!photo?.src)return;
        image.src=photo.src;image.alt=photo.title;
        if(!dialog.open)dialog.showModal();
        layout();
    };
    document.getElementById('close-desktop-preview')!.onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{if(!dialog.open)image.removeAttribute('src');});
}
