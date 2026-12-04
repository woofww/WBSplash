import { displayImage } from './display-image';
import { imageMorph, previewFrame } from './motion';
import { mountPhotoDetails } from './photo-details';
import { mountPhotoInfo } from './photo-info';
import { mountDesktopPreview } from './desktop-preview';
import type { Photo } from './types';
type PreviewContext={api:Window['desktop'];photos:()=>Photo[];saveData:()=>boolean;canOpen:()=>boolean;closeHoverPreview:()=>void;onOpen:(photo:Photo)=>void;onClose:(origin:HTMLElement|null)=>void;status:(message:string,error?:boolean)=>void;showNetworkFailure:(message:string,retry:()=>void)=>void};
export function mountPhotoPreview(context:PreviewContext){
const {api,photos,status,showNetworkFailure,closeHoverPreview}=context;
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const toolbar=document.querySelector<HTMLElement>('.toolbar')!;
const errorText=(error:unknown)=>String(error instanceof Error?error.message:error);
const bytes=(n:number)=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;
let selected=-1,origin:HTMLElement|null=null,openingRect:DOMRect|undefined,transition:Animation|undefined,closing=false,previewToken=0,saving=false;
const modal = $<HTMLDialogElement>('preview'), large = $<HTMLImageElement>('large');
const updatePhotoDetails = mountPhotoDetails(document.querySelector('.photo-caption')!);
document.querySelector('.photo-feedback')!.insertAdjacentHTML('beforebegin','<details id="photo-info" class="photo-info"><summary>拍摄信息<span id="photo-info-summary">相机与曝光参数</span></summary><div id="photo-info-body" class="photo-info-body"></div></details>');
const updatePhotoInfo = mountPhotoInfo($<HTMLDetailsElement>('photo-info'),id => api.photoInfo(id),refreshCaptionLayout);
mountDesktopPreview(()=> modal.open && !closing && selected>=0 && Number(large.style.opacity)>0 && large.getAttribute('src') ? {src:large.currentSrc || large.src,title:photos()[selected].title} : undefined);
$('save').insertAdjacentHTML('beforebegin', '<button id="load-detail" class="quiet">加载高清</button>');
document.querySelector('.photo-feedback')!.insertAdjacentHTML('beforeend','<p id="detail-status" class="detail-status" role="status" aria-live="polite"></p>');
let detailLoading: HTMLImageElement | undefined;
let detailWidth = 0, detailResizeTimer: ReturnType<typeof setTimeout> | undefined;
function cancelDetail() { clearTimeout(detailResizeTimer); detailWidth = 0; detailLoading?.removeAttribute('src'); detailLoading = undefined; }
async function loadDetail(upgrade = false) {
    const button = $<HTMLButtonElement>('load-detail');
    if (!modal.open || closing || detailLoading || (button.disabled && !upgrade) || selected < 0) return;
    const p = photos()[selected];
    if (upgrade && (p.local || context.saveData() || Number(large.style.opacity) <= 0)) return;
    const width = frame(p.width / p.height || 1.5).width * Math.min(devicePixelRatio || 1, 2);
    if (upgrade && width <= detailWidth) return;
    const token = previewToken, next = new Image();
    let completed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const remote = p.local ? undefined : displayImage(p.preview, true, context.saveData(), width);
        if (upgrade && remote === large.src) return;
        detailLoading = next;
        button.disabled = true; button.textContent = '正在变清晰…'; $('detail-status').textContent = '正在优化清晰度…';
        const src = remote ?? await api.localPreview(p.id);
        if (token !== previewToken || !modal.open) return;
        next.decoding = 'async'; next.src = src;
        await Promise.race([next.decode(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('timeout')),25000); })]);
        if (timer) clearTimeout(timer);
        // Replace pixels after motion settles; keep the thumbnail visible throughout loading.
        while (token === previewToken && modal.open && (dragY !== undefined || transition?.playState === 'running')) {
            if (transition?.playState === 'running') await transition.finished.catch(() => {});
            else await new Promise(requestAnimationFrame);
        }
        if (token !== previewToken || !modal.open) return;
        large.onload = large.onerror = null;
        large.src = next.src;
        const ratio = next.naturalWidth / next.naturalHeight;
        large.dataset.previewQuality = 'detail';
        button.textContent = '高清已载入'; button.classList.add('hidden'); $('detail-status').textContent = '';
        fit(ratio);
        detailWidth = width; completed = true;
    } catch {
        if (token === previewToken && modal.open) {
            button.disabled = false; button.textContent = '重试高清'; button.classList.remove('hidden');
            $('detail-status').textContent = '清晰预览暂未载入，当前照片仍可浏览。';
        }
    } finally {
        if (timer) clearTimeout(timer);
        if (detailLoading === next) detailLoading = undefined;
        if (token !== previewToken || large.dataset.previewQuality !== 'detail') next.removeAttribute('src');
        if (completed && token === previewToken) void loadDetail(true);
    }
}
$('load-detail').onclick = () => void loadDetail();
function frame(ratio = large.naturalWidth / large.naturalHeight || 1.5) { return previewFrame(innerWidth, document.querySelector('.photo-bar')!.getBoundingClientRect().top, ratio); }
function fit(ratio?: number) { const f = frame(ratio); Object.assign(large.style, { width: f.width + 'px', height: f.height + 'px', left: f.left + 'px', top: f.top + 'px' }); }
function refreshCaptionLayout() {
    if (!modal.open || closing || Number(large.style.opacity) <= 0) return;
    const token = previewToken, motion = transition;
    if (motion?.playState === 'running') { void motion.finished.then(() => { if (token === previewToken) refreshCaptionLayout(); }).catch(() => {}); }
    else if (dragY === undefined) fit();
}
function previewPose() {
    const style = getComputedStyle(large);
    return {transform:style.transform,clipPath:style.clipPath === 'none' ? 'inset(0% 0%)' : style.clipPath,opacity:style.opacity};
}
async function animate(reverse = false) {
    if (document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const f = frame(), current = previewPose();
    const rect = origin?.isConnected ? origin.getBoundingClientRect() : reverse ? undefined : openingRect;
    const visible = rect && rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth && rect.bottom > toolbar.getBoundingClientRect().bottom && rect.top < innerHeight;
    const full = {transform:'none',clipPath:'inset(0% 0%)',opacity:'1'};
    const tiny = visible ? {...imageMorph(rect, f),opacity:'1'} : {...(reverse ? current : full),opacity:'0'};
    transition?.cancel();
    large.style.transformOrigin = '0 0';
    const animation = large.animate(reverse ? [current, tiny] : [tiny, full], {
        duration: reverse ? 200 : 280,
        easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim(), fill: 'forwards'
    });
    transition = animation;
    await animation.finished.catch(() => {});
    if (!reverse && transition === animation) { animation.cancel(); transition = undefined; large.style.transform = ''; large.style.clipPath = ''; }
}
async function openPhoto(index: number, button?: HTMLElement) {
    closeHoverPreview();
    if(!context.canOpen())return;
    const direction=index>=selected?1:-1;
    while(index>=0&&index<photos().length&&photos()[index].missing)index+=direction;
    if (closing || index < 0 || index >= photos().length)
        return;
    finishDrag();
    const token = ++previewToken;
    cancelDetail();
    const first = !modal.open;
    selected = index;
    origin = button || document.querySelector<HTMLElement>(`[data-index="${index}"]`);
    openingRect = origin?.getBoundingClientRect();
    transition?.cancel();
    large.style.opacity = '0';
    $<HTMLButtonElement>('desktop-preview-button').disabled=true;
    large.style.transform = '';
    large.style.clipPath = ''; large.style.transformOrigin = '0 0';
    $('preview-status').textContent = '正在加载照片…';
    $('save-status').textContent = '';
    $('open-saved-folder').classList.add('hidden');
    $('retry-preview').classList.add('hidden');
    $<HTMLButtonElement>('load-detail').disabled = true;
    $('load-detail').textContent = '加载高清'; $('detail-status').textContent = '';
    $('load-detail').classList.toggle('hidden', photos()[index].local || !context.saveData());
    large.dataset.previewQuality = 'thumbnail';
    const p = photos()[index];
    updatePhotoDetails(p);
    context.onOpen(p);
    updatePhotoInfo(p.id,p.local);
    $('position').textContent = `${index + 1} / ${photos().length}`;
    ($('prev') as HTMLButtonElement).disabled = !photos().slice(0,index).some(photo=>!photo.missing);
    ($('next') as HTMLButtonElement).disabled = !photos().slice(index+1).some(photo=>!photo.missing);
    large.alt = p.title;
    if (first) {
        delete modal.dataset.closing;
        modal.showModal();
    }
    try {
        const thumb = origin?.querySelector<HTMLImageElement>('img');
        const src = thumb?.dataset.imageState === 'loaded' ? thumb.currentSrc || thumb.src : p.local ? p.thumb : displayImage(p.thumb, false, context.saveData());
        if (token !== previewToken || !modal.open)
            return;
        large.onload = async () => {
            try { await large.decode(); } catch { if (token === previewToken) large.onerror?.(new Event('error')); return; }
            if (token !== previewToken || !modal.open) return;
            fit(); large.style.opacity = '1'; $('preview-status').textContent = '';
            $<HTMLButtonElement>('desktop-preview-button').disabled=false;
            large.onload = large.onerror = null;
            $<HTMLButtonElement>('load-detail').disabled = false;
            $('retry-preview').classList.add('hidden');
            updateBloom(p, thumb);
            if (first) void animate();
            else slideIn(direction);
            if (p.local || !context.saveData()) void loadDetail();
        };
        large.onerror = () => { if (token === previewToken) {
            $('preview-status').textContent = '照片加载失败，请检查网络后重新打开。';
            $('retry-preview').classList.remove('hidden');
        } };
        large.src = src;
    }
    catch (e) {
        if (token === previewToken) {
            $('preview-status').textContent = errorText(e);
            $('retry-preview').classList.remove('hidden');
        }
    }
}
async function closePhoto() { if (closing || !modal.open)
    return; closing = true; modal.dataset.closing = 'true'; finishDrag(); previewToken++; cancelDetail(); if (!origin?.isConnected) origin = document.querySelector<HTMLElement>(`[data-index="${selected}"]`); if (Number(large.style.opacity) > 0)
    await animate(true); transition?.cancel(); modal.close(); large.removeAttribute('src'); selected = -1; closing = false;
    delete modal.dataset.closing;
    if (origin?.isConnected) { const rect = origin.getBoundingClientRect(); if (rect.top < toolbar.getBoundingClientRect().bottom || rect.bottom > innerHeight) origin.scrollIntoView({block:'center',behavior:'instant'}); origin.focus({ preventScroll: true }); }
}
$('retry-preview').onclick = () => void openPhoto(selected);
$('close-preview').onclick = () => void closePhoto();
modal.addEventListener('close', () => context.onClose(origin));
modal.oncancel = e => { e.preventDefault(); void closePhoto(); };
modal.onkeydown = e => { if (e.key === 'ArrowLeft' && !saving)
    void openPhoto(selected - 1); if (e.key === 'ArrowRight' && !saving)
    void openPhoto(selected + 1); };
$('prev').onclick = () => void openPhoto(selected - 1);
$('next').onclick = () => void openPhoto(selected + 1);
$('author').onclick = () => { const p = photos()[selected]; if (p?.authorUrl)
    void api.openLink(p.authorUrl).catch(e => { $('save-status').textContent = errorText(e); }); };
$('source').onclick = () => { const p = photos()[selected]; if (p?.sourceUrl)
    void api.openLink(p.sourceUrl).catch(e => { $('save-status').textContent = errorText(e); }); };
async function savePhoto(saveAs = false) { if (saving || selected < 0)
    return; saving = true; const id = photos()[selected].id; const btn = $('save') as HTMLButtonElement; btn.disabled = true; $('open-saved-folder').classList.add('hidden'); $('save-status').textContent = saveAs ? '请选择保存位置…' : '正在保存到 图片 / WBSplash…'; try {
    const result = await api.save(id, saveAs);
    if (modal.open && photos()[selected]?.id === id) {
        $('save-status').textContent = result.canceled ? '已取消保存' : `已保存${result.folder ? '到 图片 / WBSplash' : '原图'}（${bytes(result.bytes || 0)}）`;
        $('open-saved-folder').classList.toggle('hidden', result.canceled);
    }
}
catch (e) {
    if (modal.open && photos()[selected]?.id === id) {
        $('save-status').textContent = errorText(e);
        showNetworkFailure(errorText(e), () => { if (photos()[selected]?.id === id) void savePhoto(saveAs); });
    } else status('上一张照片保存失败：' + errorText(e), true);
}
finally {
    saving = false;
    btn.disabled = false;
} }
$('save').onclick = () => void savePhoto();
$('save-as').onclick = () => void savePhoto(true);
$('open-saved-folder').onclick = async () => { const button = $<HTMLButtonElement>('open-saved-folder'); button.disabled = true; try { await api.openSavedFolder(); } catch (e) { $('save-status').textContent = errorText(e); } finally { button.disabled = false; } };
$('wallpaper').onclick = async () => {
    if (saving || selected < 0) return;
    saving = true;
    const id = photos()[selected].id, button = $<HTMLButtonElement>('wallpaper');
    button.disabled = true;
    $('open-saved-folder').classList.add('hidden');
    $('save-status').textContent = '正在准备原图并设置桌面壁纸…';
    try { await api.wallpaper(id); if (modal.open) $('save-status').textContent = '已设为桌面壁纸，原图保留在 图片 / WBSplash。'; }
    catch (e) { $('save-status').textContent = errorText(e); showNetworkFailure(errorText(e), () => { if (photos()[selected]?.id === id) button.click(); }); }
    finally { saving = false; button.disabled = false; }
};
// Ambient bloom: average color of the current photo glows behind it.
const bloomCache = new Map<string, string>();
function updateBloom(photo: {id: string}, thumb?: HTMLImageElement | null) {
    const apply = (color: string) => modal.style.setProperty('--bloom', color);
    const cached = bloomCache.get(photo.id);
    if (cached) { apply(cached); return; }
    const image = thumb && thumb.dataset.imageState === 'loaded' ? thumb : large;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 24; canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || !image.naturalWidth) return;
        ctx.drawImage(image, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < data.length; i += 16) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
        r /= n; g /= n; b /= n;
        const max = Math.max(r, g, b), min = Math.min(r, g, b), boost = max > min ? 1.25 : 1;
        const mid = (max + min) / 2;
        const channel = (v: number) => Math.max(0, Math.min(255, Math.round(mid + (v - mid) * boost)));
        const color = `rgb(${channel(r)} ${channel(g)} ${channel(b)} / .5)`;
        bloomCache.set(photo.id, color);
        apply(color);
    } catch { /* tainted canvas or decode race: keep previous bloom */ }
}
function slideIn(direction: number) {
    if (document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    large.style.transformOrigin = '50% 50%';
    const animation = large.animate([
        { transform: `translateX(${direction * 46}px) scale(.982)`, opacity: .3 },
        { transform: 'none', opacity: 1 },
    ], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' });
    transition = animation;
    void animation.finished.then(() => { if (transition === animation) transition = undefined; }).catch(() => {});
}
let dragY: number | undefined, dragX: number | undefined, dragAxis: 'x' | 'y' | undefined, dragPointer: number | undefined, dragFrame: number | undefined;
let dragOffset = 0, dragOffsetX = 0, dragBase = 'none';
function paintDrag() {
    if (dragAxis === 'x') {
        large.style.transform = `translateX(${dragOffsetX * .82}px)${dragBase === 'none' ? '' : ' ' + dragBase}`;
        large.style.opacity = String(Math.max(.55, 1 - Math.abs(dragOffsetX) / 900));
        return;
    }
    large.style.transform = `translateY(${dragOffset * .65}px)${dragBase === 'none' ? '' : ' ' + dragBase}`;
}
function finishDrag() {
    if (dragFrame !== undefined) cancelAnimationFrame(dragFrame);
    dragFrame = undefined;
    if (dragY !== undefined) paintDrag();
    dragY = undefined; dragX = undefined; dragAxis = undefined; dragOffsetX = 0;
    const pointer = dragPointer;
    dragPointer = undefined;
    if (pointer !== undefined && large.hasPointerCapture(pointer)) large.releasePointerCapture(pointer);
}
function returnFromDrag() {
    const {transform:from,clipPath,opacity} = previewPose();
    transition?.cancel();
    if ((dragOffset === 0 && dragBase === 'none' && clipPath === 'inset(0% 0%)' && opacity === '1') || document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        large.style.transform = ''; large.style.clipPath = ''; large.style.opacity = '1'; fit(); return;
    }
    const animation = large.animate([{transform:from,clipPath,opacity},{transform:'none',clipPath:'inset(0% 0%)',opacity:'1'}], {
        duration:200, easing:getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim(), fill:'forwards'
    });
    transition = animation;
    void animation.finished.then(() => {
        if (transition !== animation) return;
        animation.cancel(); transition = undefined; large.style.transform = ''; large.style.clipPath = ''; large.style.opacity = '1'; fit();
    }).catch(() => {});
}
large.onpointerdown = e => { if (e.button !== 0 || closing)
    return; if (dragY !== undefined) return; const pose = previewPose(); dragBase = pose.transform; transition?.cancel(); transition = undefined; large.style.transform = dragBase; large.style.clipPath = pose.clipPath; large.style.opacity = pose.opacity; dragY = e.clientY; dragX = e.clientX; dragAxis = undefined; dragPointer = e.pointerId; dragOffset = 0; dragOffsetX = 0; large.setPointerCapture(e.pointerId); };
large.onpointermove = e => { if (dragY === undefined || dragX === undefined || dragPointer !== e.pointerId)
    return; const dx = e.clientX - dragX, dy = e.clientY - dragY;
    if (dragAxis === undefined && Math.max(Math.abs(dx), Math.abs(dy)) > 10) dragAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    dragOffset = dy; dragOffsetX = dx;
    if (dragFrame === undefined) dragFrame = requestAnimationFrame(() => { dragFrame = undefined; paintDrag(); }); };
large.onpointerup = e => { if (dragY === undefined || dragX === undefined || dragPointer !== e.pointerId)
    return; const distance = e.clientY - dragY, distanceX = e.clientX - dragX, axis = dragAxis; dragOffset = distance; dragOffsetX = distanceX; finishDrag();
    if (axis === 'x') { if (Math.abs(distanceX) > 80) void openPhoto(selected + (distanceX < 0 ? 1 : -1)); else returnFromDrag(); }
    else if (Math.abs(distance) > 110) void closePhoto(); else returnFromDrag(); };
large.onpointercancel = e => { if (dragPointer !== e.pointerId) return; finishDrag(); returnFromDrag(); };
large.onlostpointercapture = e => { if (dragPointer !== e.pointerId) return; finishDrag(); returnFromDrag(); };
window.onresize = () => {
    // A late WebView resize must not kill an in-progress drag: refit the
    // frame, then repaint the current drag displacement and keep the
    // gesture (dragY/dragPointer/dragOffset/dragBase) alive. Only the
    // pending paint frame is dropped; the next pointermove reschedules it.
    const dragging = dragY !== undefined;
    if (dragFrame !== undefined) cancelAnimationFrame(dragFrame);
    dragFrame = undefined;
    transition?.cancel(); transition = undefined;
    large.style.clipPath = '';
    if (Number(large.style.opacity) > 0) large.style.opacity = '1';
    if (modal.open) fit();
    if (dragging && (dragOffset !== 0 || dragBase !== 'none')) paintDrag();
    else large.style.transform = '';
    clearTimeout(detailResizeTimer); detailResizeTimer = setTimeout(() => { void loadDetail(true); },250);
};

return {open:openPhoto,close:closePhoto,save:savePhoto,get index(){return selected;},get isOpen(){return modal.open;},get photo(){return photos()[selected];}};
}
