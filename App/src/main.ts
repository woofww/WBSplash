import './style.css';
import './fluent.css';
import './macos.css';
import './hover-preview.css';
import './discovery.css';
import './appearance.css';
import './photo-details.css';
import './favorites.css';
import './desktop';
import { mountLazyImages } from './lazy-images';
import { renderGallery } from './gallery';
import { mountHoverPreview } from './hover-preview';
import { mountCardTilt } from './card-tilt';
import { colors, themes, orientations, discoverySelection, safeCollectionCover, type SearchFilters } from './discovery';
import { mountCollectionCovers } from './collection-covers';
import { mountLightDismiss } from './light-dismiss';
import { networkNotice } from './network-notice';
import { mountScrollLoading } from './scroll-loading';
import { displayImage } from './display-image';
import { heart } from './favorites';
import { mountFavoriteControls } from './favorite-controls';
import { animate, mountDiscoveryFeedback, motionLevel, spring } from './ui-motion';
import { beginGridFlip, forceEnter } from './grid-motion';
import { mountUpdater } from './updater';
import { mountAppearance, type AppearancePreferences, type SystemTheme } from './appearance';
import appIcon from '../assets/icon.svg?url';
import type { Photo,Group,Topic,Connection } from './types';
import { mountPhotoPreview } from './photo-preview';
import { mountGuide, openShortcuts, emptyShortcutHint, refreshEmptyHint } from './guide';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
mountLightDismiss();
// Keep the gallery still while any modal dialog is open: wheel events over a
// sheet (or its backdrop) must not chain through to the page behind it.
let keyboardModality = false;
document.addEventListener('pointerdown', () => { keyboardModality = false; }, true);
document.addEventListener('keydown', event => { if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') keyboardModality = true; }, true);
const syncDialogState = () => {
    const open = document.querySelector<HTMLDialogElement>('dialog[open]');
    document.body.style.overflow = open ? 'hidden' : '';
    // showModal autofocuses the first control (usually the close button),
    // which paints a focus ring even for mouse users. When the dialog was
    // opened with the mouse, park focus on the dialog itself instead; the
    // ring then only appears once the user actually tabs with the keyboard.
    if (open && !keyboardModality && open.contains(document.activeElement) && document.activeElement !== open) {
        if (!open.hasAttribute('tabindex')) open.setAttribute('tabindex', '-1');
        open.focus({ preventScroll: true });
    }
};
new MutationObserver(syncDialogState).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
syncDialogState();
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const credit = (p: Photo, i: number) => p.local ? escape(p.author) : `<button class="credit text" data-author="${i}">${escape(p.author)}</button> / <button class="credit text" data-source="${i}">Unsplash</button>`;
const icons = { settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z"/>', storage: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>', search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>' };
const icon = (key: keyof typeof icons) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">${icons[key]}</svg>`;
document.querySelector('#app')!.innerHTML = `
<header class="toolbar"><div class="brand"><img src="${appIcon}" alt="" class="brand-mark">WBSplash</div><nav aria-label="图库"><button id="online" class="tab selected">精选</button><button id="local" class="tab">本地图库</button><button id="topics" class="tab">专题</button></nav><div class="tools"><button id="collections" class="icon" title="导入 Collection" aria-label="导入 Collection"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="7" width="16" height="14" rx="2"></rect><path d="M17 3H3v14M9 14h8m-4-4v8"></path></svg></button><button id="cache" class="icon" title="缓存与存储" aria-label="缓存与存储">${icon('storage')}</button><button id="settings" class="icon" title="连接设置" aria-label="连接设置">${icon('settings')}</button></div></header>
<main><div class="gallery-tools"><form id="search"><span>${icon('search')}</span><input id="query" maxlength="100" placeholder="搜索山野、海岸、建筑…" aria-label="搜索 Unsplash 照片"><button class="small" type="submit">搜索</button></form><div id="local-commands" class="local-commands hidden"><button id="directory" class="small">打开文件夹</button><button id="import" class="small">添加文件</button><span id="folder-name" class="folder-name">本地图库</span></div><span id="group-title" class="group-title hidden"></span><span id="count" class="subtle"></span></div><div id="status" role="status" aria-live="polite"></div><div id="empty" class="empty hidden"></div><div id="grid" class="grid" role="group" aria-label="照片网格，可用方向键浏览，F 键收藏"></div><div class="more"><button id="more" class="small hidden">继续浏览</button></div></main>
<dialog id="preview" class="preview" aria-label="照片预览"><button id="close-preview" class="icon close" aria-label="关闭预览">${icon('close')}</button><div id="preview-status" class="preview-status" role="status"></div><img id="large" alt="" draggable="false"><footer class="photo-bar"><div class="photo-caption"><h2 id="photo-title"></h2><div class="photo-credit"><span id="credit-label">摄影</span><button id="author" class="text"></button><span id="local-origin" class="hidden"></span><span id="source-separator" aria-hidden="true">·</span><button id="source" class="text">Unsplash</button></div><div class="photo-facts"><span>原始尺寸</span><span id="dimensions"></span></div></div><div class="photo-tools"><div class="photo-navigation" role="group" aria-label="浏览照片"><button id="prev" class="icon" aria-label="上一张">‹</button><span id="position" aria-live="polite"></span><button id="next" class="icon" aria-label="下一张">›</button></div><div class="photo-actions"><button id="save" class="primary">${icon('download')}保存原图</button><button id="save-as" class="icon" title="另存为…" aria-label="另存为…">…</button></div></div><div class="photo-feedback"><p id="save-status" role="status" aria-live="polite"></p></div></footer></dialog>
<dialog id="preferences" class="sheet" aria-labelledby="settings-title"><div class="sheet-heading"><h2 id="settings-title">连接设置</h2><button id="close-settings" class="icon" aria-label="关闭设置">${icon('close')}</button></div><p>连接 Unsplash，发现更多摄影作品。</p><form id="key-form"><label for="key">Access Key</label><input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="粘贴你的 Access Key"><p class="hint">密钥仅在本机使用，保存到系统凭据库。无需 Secret Key。</p><div class="row"><button id="connect" class="primary" type="submit">保存并连接</button><button id="forget" class="quiet" type="button">移除密钥</button></div></form><p id="connection-status" role="status" aria-live="polite"></p></dialog>
<dialog id="storage" class="sheet" aria-labelledby="storage-title"><div class="sheet-heading"><h2 id="storage-title">缓存与存储</h2><button id="close-cache" class="icon" aria-label="关闭缓存管理">${icon('close')}</button></div><p>把空间留给喜欢的照片。</p><div class="storage-total"><span>可清理缓存</span><strong id="cache-total">正在读取…</strong></div><div class="storage-row"><span>本地缩略图与预览缓存</span><span id="image-size">—</span></div><div class="storage-row"><span>图库请求缓存</span><span id="metadata-size">—</span></div><p class="hint">清理应用生成的图片预览和图库请求数据，源图、已保存照片与连接密钥保留。系统 WebView 的网络缓存由系统管理，不计入此处。</p><button id="clear-cache" class="primary" disabled>清理缓存</button><p id="cache-status" role="status" aria-live="polite"></p></dialog>`;
const api = window.desktop;
const toolbar = document.querySelector<HTMLElement>('.toolbar')!;
document.querySelector('.tools')!.insertAdjacentHTML('afterbegin', `<button id="open-search" class="icon" title="搜索照片" aria-label="搜索照片" aria-expanded="false">${icon('search')}</button>`);
let searchOpen = false;
$('open-search').onclick = () => { const expand = section !== 'online' || !searchOpen; if (section !== 'online') switchSection('online'); searchOpen = expand; paint(); $('open-search').setAttribute('aria-expanded', String(searchOpen)); if (searchOpen) $('query').focus(); };
toolbar.insertAdjacentHTML('beforeend', '<div class="window-controls"><button id="window-minimize" aria-label="最小化" title="最小化"><svg viewBox="0 0 16 16"><path d="M3 8h10"/></svg></button><button id="window-maximize" aria-label="最大化或还原" title="最大化或还原"><svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9"/></svg></button><button id="window-close" aria-label="关闭窗口" title="关闭"><svg viewBox="0 0 16 16"><path d="m3 3 10 10M13 3 3 13"/></svg></button></div>');
for (const action of ['minimize', 'maximize', 'close'] as const) $('window-' + action).onclick = () => { void api.windowControl(action).catch(e => status(errorText(e), true)); };
toolbar.onmousedown = event => { if (event.button === 0 && event.detail === 1 && ['windows', 'macos'].includes(document.documentElement.dataset.platform || '') && !(event.target as HTMLElement).closest('button,input,nav')) void api.windowControl('drag').catch(console.error); };
toolbar.ondblclick = event => { if (document.documentElement.dataset.platform === 'windows' && !(event.target as HTMLElement).closest('button,input,nav')) void api.windowControl('maximize').catch(console.error); };
let autoLoad = true;
let saveData = false;
try { saveData = localStorage.getItem('wbsplash.saveData') === 'true'; } catch {}
try { autoLoad = localStorage.getItem('wbsplash.autoLoad') !== 'false'; } catch { /* Storage may be unavailable. */ }
$('preferences').insertAdjacentHTML('beforeend', '<div class="browse-setting"><div><strong>滚动自动加载</strong><p class="hint" id="auto-load-hint">接近底部时加载下一页。关闭后点击“继续浏览”，缩略图仍按需加载。</p></div><input id="auto-load" type="checkbox" role="switch" aria-label="滚动自动加载" aria-describedby="auto-load-hint"></div>');
const autoLoadInput = $<HTMLInputElement>('auto-load');
autoLoadInput.checked = autoLoad;
const scrollLoading = mountScrollLoading($('more').parentElement!, () => autoLoad, () => section === 'online' && hasMore && !loading && page < 100, () => load(true));
autoLoadInput.onchange = () => { autoLoad = autoLoadInput.checked; try { localStorage.setItem('wbsplash.autoLoad', String(autoLoad)); } catch {} scrollLoading.resume(); };
$('preferences').insertAdjacentHTML('beforeend', '<div class="browse-setting"><div><strong>严格省流模式</strong><p class="hint" id="save-data-hint">默认点开即见，随后自动变清晰，不加载原图。开启后，在线照片仅使用缩略图，由你手动加载清晰预览；保存及设置壁纸仍使用原图。</p></div><input id="save-data" type="checkbox" role="switch" aria-label="严格省流模式" aria-describedby="save-data-hint"></div>');
$<HTMLInputElement>('save-data').checked = saveData;
$('save-data').onchange = () => { saveData = $<HTMLInputElement>('save-data').checked; try { localStorage.setItem('wbsplash.saveData', String(saveData)); } catch {} if (section === 'online') paint(); };
$('preferences').insertAdjacentHTML('beforeend', '<div class="browse-setting tray-setting"><div><strong>菜单栏壁纸轮换</strong><p class="hint" id="tray-hint">WBSplash 会留在 macOS 菜单栏：点图标快速换壁纸，关闭窗口也不会退出。轮换从收藏与本地图库中随机挑选。</p></div><input id="tray-rotate" type="checkbox" role="switch" aria-label="自动轮换壁纸" aria-describedby="tray-hint"></div><div class="browse-setting tray-setting"><div><strong>轮换间隔</strong><p class="hint">轮换开启后按此间隔自动换一张。</p></div><select id="tray-interval" aria-label="轮换间隔"><option value="1">每小时</option><option value="6">每 6 小时</option><option value="24">每天</option></select></div>');
void api.trayPanelData().then(data => { $<HTMLInputElement>('tray-rotate').checked = data.rotate.enabled; $<HTMLSelectElement>('tray-interval').value = String(data.rotate.intervalHours); }).catch(() => { /* Menu bar controls exist on macOS only. */ });
const applyTrayRotate = () => { void api.trayRotateConfig($<HTMLInputElement>('tray-rotate').checked, Number($<HTMLSelectElement>('tray-interval').value)).catch(e => status(errorText(e), true)); };
$('tray-rotate').onchange = applyTrayRotate;
$('tray-interval').onchange = applyTrayRotate;
$('save').insertAdjacentHTML('beforebegin', '<button id="wallpaper" class="quiet">设为桌面壁纸</button>');
$('save-status').insertAdjacentHTML('afterend', '<button id="open-saved-folder" class="text hidden">打开所在文件夹</button>');
$('preview-status').insertAdjacentHTML('afterend', '<button id="retry-preview" class="quiet preview-retry hidden">重新加载照片</button>');
let activeGroup: Group | null = null;
let searchFilters:SearchFilters={color:'',orientation:'landscape'}, discoveryTitle='';
let section: 'online' | 'local' | 'favorites' = 'online', onlinePhotos: Photo[] = [], localPhotos: Photo[] = [], favoritePhotos:Photo[]=[], page = 1, hasMore = false, query = '', requestId = 0, loading = false;
type ViewState = { photos: Photo[]; page: number; hasMore: boolean; query: string; input: string; searchOpen: boolean; y: number; filters:SearchFilters; discoveryTitle:string };
const views = new Map<string, ViewState>();
const viewKey = () => section !== 'online' ? section : activeGroup ? `${activeGroup.kind}:${activeGroup.id}` : discoveryTitle ? 'discover' : 'online';
function rememberView() {
    const key = viewKey();
    views.delete(key);
    views.set(key, { photos: onlinePhotos, page, hasMore, query, input: $<HTMLInputElement>('query').value, searchOpen, y: scrollY, filters:{...searchFilters}, discoveryTitle });
    if (views.size > 8) {
        const oldestGroup = [...views.keys()].find(id => id !== 'online' && id !== 'local' && id !== 'favorites' && id !== key);
        if (oldestGroup) views.delete(oldestGroup);
    }
}
const photos = () => section === 'online' ? onlinePhotos : section==='local'?localPhotos:favoritePhotos;
const favoriteControls=mountFavoriteControls({api,currentPhoto:()=>preview.photo,isPreviewOpen:()=>preview.isOpen,status,
    onChanged:()=>{if(section==='favorites'&&!preview.isOpen){favoritePhotos=favoritePhotos.filter(photo=>favorites.has(photo.id));paint();}}});
const favorites=favoriteControls.store;
let favoriteGeneration=0,favoritesError='';
async function restoreFavorites(){
    const generation=++favoriteGeneration;const token=requestId;loading=true;favoritesError='';paint();status('正在读取收藏…');
    try {await favorites.refresh();const result=await api.favorites();await favorites.refresh();if(generation!==favoriteGeneration)return;favoritePhotos=result.filter(p=>favorites.has(p.id));
        if(section==='favorites'&&token===requestId)status(favoritePhotos.some(p=>p.missing)?'部分本地照片不可用，可重新定位；收藏记录已保留。':'收藏仅保存在本机，最多500张，不自动下载原图。');
    }catch(e){if(generation===favoriteGeneration&&section==='favorites'&&token===requestId){favoritesError=errorText(e);status(favoritesError,true);}}
    finally{if(generation===favoriteGeneration&&section==='favorites'&&token===requestId){loading=false;paint();}}
}
$('favorites').onclick=()=>{rememberView();requestId++;section='favorites';activeGroup=null;loading=false;paint();window.scrollTo({top:views.get('favorites')?.y||0,behavior:'instant'});void restoreFavorites();};
$('empty').addEventListener('click',event=>{if((event.target as HTMLElement).closest('#retry-favorites'))void restoreFavorites();});
const errorText = (e: unknown) => String(e instanceof Error ? e.message : e);
const bytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
function status(text: string, error = false) { $('status').textContent = text; $('status').className = error ? 'error' : ''; }
let imageLoader: ReturnType<typeof mountLazyImages> | undefined;
const closeHoverPreview = mountHoverPreview($('grid'));
mountCardTilt($('grid'));
// Roving tabindex: the photo grid is a single Tab stop and arrow keys move inside it.
let gridRovingKey: string | undefined;
const gridItems = () => [...$('grid').querySelectorAll<HTMLButtonElement>('.photo:not([disabled]),[data-relocate]:not([disabled])')];
const gridItemKey = (item: HTMLElement) => item.dataset.index !== undefined ? `photo:${item.dataset.index}` : `relocate:${item.dataset.relocate}`;
function applyGridTabindex() {
    const items = gridItems();
    const active = items.find(item => gridItemKey(item) === gridRovingKey) ?? items[0];
    for (const item of $('grid').querySelectorAll<HTMLButtonElement>('.photo,[data-relocate],.favorite-toggle')) item.tabIndex = -1;
    if (active) active.tabIndex = 0;
    return active;
}
function captureGridFocus() {
    const focused = document.activeElement as HTMLElement | null;
    const article = focused && $('grid').contains(focused) ? focused.closest('article') : null;
    const item = article?.querySelector<HTMLElement>('.photo,[data-relocate]');
    return item ? gridItemKey(item) : undefined;
}
// Sliding tab indicator: a single element glides under the selected tab.
// Windows renders it as the accent underline, macOS as the segmented pill (CSS).
const tabNav = document.querySelector<HTMLElement>('nav')!;
tabNav.setAttribute('role', 'tablist');
const tabIndicator = document.createElement('span');
tabIndicator.className = 'tab-indicator';
tabIndicator.setAttribute('aria-hidden', 'true');
tabNav.prepend(tabIndicator);
tabNav.classList.add('has-indicator');
let indicatorControl: ReturnType<typeof animate> | undefined;
let indicatorPos = { x: 0, w: 0, ready: false };
function syncTabIndicator(animated = true) {
    const tabs = [...tabNav.querySelectorAll<HTMLButtonElement>('.tab')];
    for (const t of tabs) { t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', String(t.classList.contains('selected'))); }
    const sel = tabs.find(t => t.classList.contains('selected')) ?? tabs[0];
    if (!sel) return;
    for (const t of tabs) t.tabIndex = t === sel ? 0 : -1;
    const x = sel.offsetLeft, w = sel.offsetWidth;
    indicatorControl?.cancel();
    if (!animated || !indicatorPos.ready || motionLevel() !== 'full') {
        tabIndicator.style.transform = `translateX(${x}px)`;
        tabIndicator.style.width = `${w}px`;
        indicatorPos = { x, w, ready: true };
        return;
    }
    const from = indicatorPos;
    indicatorPos = { x, w, ready: true };
    indicatorControl = animate(tabIndicator,
        { transform: [`translateX(${from.x}px)`, `translateX(${x}px)`], width: [`${from.w}px`, `${w}px`] },
        { type: spring, duration: .45, bounce: .16 });
}
new ResizeObserver(() => syncTabIndicator(false)).observe(tabNav);
// Manual-activation tablist: arrows move focus, Enter/Space activates (native click),
// so arrowing onto 发现 never pops its dialog by surprise.
tabNav.addEventListener('keydown', event => {
    const tabs = [...tabNav.querySelectorAll<HTMLButtonElement>('.tab')];
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const next = event.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length]
        : event.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length]
        : event.key === 'Home' ? tabs[0]
        : event.key === 'End' ? tabs[tabs.length - 1] : undefined;
    if (next) { event.preventDefault(); next.focus(); }
});
tabNav.addEventListener('focusin', event => {
    const t = (event.target as HTMLElement).closest<HTMLButtonElement>('.tab');
    if (t) for (const tab of tabNav.querySelectorAll<HTMLButtonElement>('.tab')) tab.tabIndex = tab === t ? 0 : -1;
});
function paint(_append = false) {
    closeHoverPreview();
    const list = photos();
    $('online').classList.toggle('selected', section === 'online' && !activeGroup && !discoveryTitle);
    $('topics').classList.toggle('selected', section === 'online' && (activeGroup?.kind === 'topic' || !!discoveryTitle));
    $('group-title').classList.toggle('hidden', section !== 'online' || (!activeGroup && !discoveryTitle));
    $('group-title').textContent = activeGroup?.title || discoveryTitle;
    $('clear-discovery')?.classList.toggle('hidden',section!=='online'||!!activeGroup||!discoveryTitle);
    $('local').classList.toggle('selected', section === 'local');
    $('favorites').classList.toggle('selected', section === 'favorites');
    $('search').classList.toggle('hidden', section !== 'online' || !searchOpen);
    $('open-search').setAttribute('aria-expanded', String(section === 'online' && searchOpen));
    $('local-commands').classList.toggle('hidden', section !== 'local');
    $('more').classList.toggle('hidden', section !== 'online' || !hasMore);
    $<HTMLButtonElement>('more').disabled = loading;
    $('count').textContent = list.length ? `${list.length} 张作品` : '';
    const cards = list.map((p, i) => ({key:p.id, html:`<article>${p.missing?`<div class="favorite-missing"><p>${escape(p.title)}<br>源文件已移动或无法读取</p><button class="text" data-relocate="${escape(p.id)}">重新定位</button></div>`:`<button class="photo" data-index="${i}" aria-label="预览 ${escape(p.title)}" style="background:${p.color}"><img data-src="${escape(p.local ? p.thumb : displayImage(p.thumb, false, saveData))}" data-alt="${escape(p.title)}" alt="" loading="eager" decoding="async"><span class="view-hint">查看照片</span></button>`}<button class="favorite-toggle" data-favorite-id="${escape(p.id)}" aria-label="收藏照片" aria-pressed="false">${heart}</button><div class="caption"><span title="${escape(p.title)}">${escape(p.title)}</span><span>${credit(p, i)}</span></div></article>`}));
    const lostGridFocus = captureGridFocus();
    const finishGridFlip = beginGridFlip($('grid'));
    renderGallery($('grid'), cards);
    finishGridFlip(_append);
    syncTabIndicator();
    for(const button of $('grid').querySelectorAll<HTMLButtonElement>('.photo'))button.disabled=section==='favorites'&&loading;
    const rovingItem = applyGridTabindex();
    if (lostGridFocus !== undefined && document.activeElement === document.body && rovingItem) { const item = gridItems().find(i => gridItemKey(i) === lostGridFocus) ?? rovingItem; item.focus({ preventScroll: true }); }
    favoriteControls.refreshButtons();
    $('empty').classList.toggle('hidden', (list.length > 0 && !(section==='favorites'&&favoritesError)) || loading);
    $('empty').innerHTML = (section === 'favorites' ? favoritesError?'<h2>暂时无法读取收藏</h2><p>原收藏记录未改动，请重试。</p><button id="retry-favorites" class="quiet favorites-retry">重试读取</button>':'<h2>把喜欢的风景，留在这里。</h2><p>点击照片上的爱心即可收藏，取消收藏不会删除照片。</p>' : section === 'local' ? '<h2>你的照片，也值得好好看。</h2><p>打开一个图片文件夹，包含子目录；也可单独添加文件。</p>' : '<h2>下一片风景，等你发现。</h2><p>配置连接后开始浏览，也可以先添加本地照片。</p>') + (section === 'favorites' && favoritesError ? '' : `<p class="empty-hint">${emptyShortcutHint()}</p>`);
    if (imageLoader) imageLoader.observe(); else imageLoader = mountLazyImages($('grid'));
    queueMicrotask(() => scrollLoading.check());
}
async function load(append = false, refresh = false) {
    if (append && (loading || !hasMore || section !== 'online')) return;
    let progressed = false;
    const token = ++requestId;
    loading = true;
    if (!append) scrollLoading.resume();
    status(append ? '正在加载下一组…' : '正在寻找下一片风景…');
    ($('more') as HTMLButtonElement).disabled = true;
    try {
        const result = activeGroup ? await api.groupPhotos(activeGroup.kind, activeGroup.id, append ? page + 1 : 1) : await api.list(query, append ? page + 1 : 1, refresh, {...searchFilters});
        if (token !== requestId || section !== 'online')
            return;
        page = append ? page + 1 : 1;
        const previousCount = onlinePhotos.length;
        onlinePhotos = append ? [...onlinePhotos, ...result.photos.filter(p => !onlinePhotos.some(old => old.id === p.id))] : result.photos;
        progressed = append ? onlinePhotos.length > previousCount : onlinePhotos.length > 0;
        hasMore = result.hasMore && page < 100;
        status(result.cached ? '已显示最近浏览的图库' : '摄影作品来自 Unsplash');
    }
    catch (e) {
        if (token === requestId) {
            scrollLoading.pause();
            status(errorText(e), true);
            showNetworkFailure(errorText(e), () => void load(append, true));
        }
    }
    finally {
        if (token === requestId) {
            loading = false;
            paint(append);
        }
    }
    return progressed;
}
function switchSection(next: 'online' | 'local', group: Group | null = null) {
    rememberView(); requestId++; loading = false; section = next; activeGroup = group;
    const remembered = views.get(next === 'local' ? 'local' : group ? `${group.kind}:${group.id}` : 'online');
    if (next === 'online') {
        onlinePhotos = remembered?.photos || []; page = remembered?.page || 1;
        hasMore = remembered?.hasMore || false; query = remembered?.query || '';
        searchOpen = remembered?.searchOpen || false;
        searchFilters = remembered?.filters || {color:'',orientation:'landscape'};
        discoveryTitle = remembered?.discoveryTitle || '';
        $<HTMLInputElement>('query').value = remembered?.input || '';
    }
    status(next === 'local' ? '照片保留在原来的位置，不会复制或改动源文件。' : '摄影作品来自 Unsplash');
    paint(); window.scrollTo({ top: remembered?.y || 0, behavior: 'instant' });
    if (next === 'online' && !onlinePhotos.length)
    void load(); if (next === 'local' && !localRestored)
    void restoreLibrary(); }
let localRestored = false, localGeneration = 0, localBusy = false;
function localControls(busy: boolean) { localBusy = busy; $<HTMLButtonElement>('directory').disabled = busy; $<HTMLButtonElement>('import').disabled = busy; }
async function restoreLibrary() { const generation = ++localGeneration; localRestored = true; status('正在读取本地图库…'); try {
    const result = await api.localLibrary();
    if (generation !== localGeneration)
        return;
    localPhotos = [...localPhotos, ...result.photos.filter(p => !localPhotos.some(old => old.id === p.id))];
    $('folder-name').textContent = result.directories.length ? result.directories.join('、') : '本地图库';
    if (section === 'local') {
        paint();
        status(result.missing ? '部分目录已移动或不可访问，可重新打开文件夹。' : '源图保留在原目录，支持 JPG、PNG 和 WebP。');
    }
}
catch (e) {
    if (generation === localGeneration) { localRestored = false; status(errorText(e), true); }
} }
$('directory').onclick = async () => { if (localBusy) return; localControls(true); status('请选择图片目录…'); try {
    const result = await api.openDirectory();
    if (result) {
        localGeneration++;
        localPhotos = result.photos;
        $('folder-name').textContent = result.name;
        paint();
        status(result.truncated ? '已载入前 500 张图片，目录较大时可选择更小的子目录。' : result.photos.length ? '已打开 ' + result.name + '，源图不会复制或改动。' : '此目录没有可读取的 JPG、PNG 或 WebP 图片。');
    }
    else
        status('已取消打开文件夹。');
}
catch (e) {
    status(errorText(e), true);
}
finally {
    localControls(false);
} };
$('online').onclick = () => switchSection('online');
$('local').onclick = () => switchSection('local');
$('search').onsubmit = e => { e.preventDefault(); const value = $<HTMLInputElement>('query').value.trim(); const sameQuery = section === 'online' && !activeGroup && value === query; rememberView(); requestId++; loading = true; section = 'online'; query = value; searchOpen = true; activeGroup = null; if (!sameQuery && discoveryTitle) discoveryTitle = [value || '壁纸', colors.find(c=>c.id===searchFilters.color)?.label, orientations.find(o=>o.id===searchFilters.orientation)?.label].filter(Boolean).join(' · '); if (!sameQuery) { onlinePhotos = []; page = 1; hasMore = false; } paint(); if (!sameQuery) window.scrollTo({top:0,behavior:'instant'}); void load(false, true); };
$('more').onclick = () => { void load(true); };
$('import').onclick = async () => { if (localBusy) return; localControls(true); try {
    const imported = await api.importLocal();
    if (imported.length) localGeneration++;
    localPhotos = [...localPhotos, ...imported.filter(p => !localPhotos.some(old => old.id === p.id))];
    paint();
    status(imported.length ? `已添加 ${imported.length} 张照片` : '未添加照片；支持 JPG、PNG、WebP，每张不超过 100 MB。');
}
catch (e) {
    status(errorText(e), true);
}
finally {
    localControls(false);
} };
$('grid').onclick = e => {
const favorite=(e.target as HTMLElement).closest<HTMLElement>('[data-favorite-id]');if(favorite){const photo=photos().find(p=>p.id===favorite.dataset.favoriteId);if(photo)void favoriteControls.toggle(photo,e.detail!==0);return;}
const relocate=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-relocate]');if(relocate){relocate.disabled=true;void api.relocateFavorite(relocate.dataset.relocate!).then(changed=>{if(changed&&section==='favorites')return restoreFavorites();}).catch(e=>status(errorText(e),true)).finally(()=>{relocate.disabled=false;});return;}
const author = (e.target as HTMLElement).closest<HTMLElement>('[data-author],[data-source]'); if (author) {
    const p = photos()[Number(author.dataset.author ?? author.dataset.source)];
    const url = author.dataset.author !== undefined ? p?.authorUrl : p?.sourceUrl;
    if (url)
        void api.openLink(url).catch(e => status(errorText(e), true));
    return;
} const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-index]'); if (target) {
    const image = target.querySelector<HTMLImageElement>('img');
    if (image?.dataset.imageState === 'failed') { imageLoader?.retry(image); return; }
    void preview.open(Number(target.dataset.index), target);
} };
$('grid').addEventListener('focusin', event => {
    forceEnter(event.target as HTMLElement);
    const item = (event.target as HTMLElement).closest('article')?.querySelector<HTMLElement>('.photo,[data-relocate]');
    if (item) { gridRovingKey = gridItemKey(item); applyGridTabindex(); }
});
$('grid').addEventListener('keydown', event => {
    const article = (event.target as HTMLElement).closest('article');
    const current = article?.querySelector<HTMLButtonElement>('.photo:not([disabled]),[data-relocate]:not([disabled])');
    if (!current) return;
    const items = gridItems();
    const index = items.indexOf(current);
    if (index < 0) return;
    if ((event.key === 'f' || event.key === 'F') && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const photo = current.dataset.index !== undefined ? photos()[Number(current.dataset.index)] : photos().find(p => p.id === current.dataset.relocate);
        if (photo) { event.preventDefault(); void favoriteControls.toggle(photo, false); }
        return;
    }
    const columns = Math.max(1, getComputedStyle($('grid')).gridTemplateColumns.split(' ').filter(Boolean).length);
    const row = Math.floor(index / columns), lastRow = Math.floor((items.length - 1) / columns);
    let next: number | undefined;
    switch (event.key) {
        case 'ArrowRight': next = index + 1; break;
        case 'ArrowLeft': next = index - 1; break;
        case 'ArrowDown': next = index + columns < items.length ? index + columns : row < lastRow ? items.length - 1 : undefined; break;
        case 'ArrowUp': next = index - columns >= 0 ? index - columns : row > 0 ? index % columns : undefined; break;
        case 'Home': next = 0; break;
        case 'End': next = items.length - 1; break;
        default: return;
    }
    event.preventDefault();
    if (next === undefined || next < 0 || next >= items.length || next === index) return;
    const item = items[next];
    gridRovingKey = gridItemKey(item);
    applyGridTabindex();
    item.focus({ preventScroll: true });
    item.scrollIntoView({ block: 'nearest' });
});
const preview=mountPhotoPreview({api,photos,saveData:()=>saveData,canOpen:()=>!(section==='favorites'&&loading),closeHoverPreview,
    onOpen:()=>favoriteControls.refreshButtons(),
    onClose:origin=>{scrollLoading.check();if(section==='favorites'){const kept=favoritePhotos.filter(p=>favorites.has(p.id));if(kept.length!==favoritePhotos.length){favoritePhotos=kept;paint();if(!origin?.isConnected)$('favorites').focus();}}},
    status,showNetworkFailure});
const preferences = $<HTMLDialogElement>('preferences');
preferences.addEventListener('close', () => scrollLoading.check());
let keyConfigured = false;
function showConnection(configured: boolean) {
    keyConfigured = configured;
    const input = $<HTMLInputElement>('key');
    input.value = configured ? '••••••••••••' : '';
    input.disabled = configured;
    $<HTMLButtonElement>('connect').disabled = configured;
    $('connect').textContent = configured ? '密钥已导入' : '保存并连接';
    $<HTMLButtonElement>('forget').disabled = !configured;
    $('connection-status').textContent = configured ? '已导入 · •••••••••••• · 保存在本机系统凭据库。更换前请先移除。' : '尚未配置 Access Key。';
}
$('settings').onclick = async () => { preferences.showModal(); $<HTMLInputElement>('key').disabled = true; $<HTMLButtonElement>('connect').disabled = true; try {
    const c = await api.connection();
    showConnection(c.configured);
}
catch (e) {
    $('connection-status').textContent = errorText(e);
} };
$('close-settings').onclick = () => preferences.close();
$('key-form').onsubmit = async (e) => { e.preventDefault(); if (keyConfigured) return; const input = $<HTMLInputElement>('key'), btn = $<HTMLButtonElement>('connect'); btn.disabled = true; try {
    await api.setKey(input.value);
    showConnection(true);
    preferences.close();
    section = 'online';
    paint();
    void load(false, true);
}
catch (e) {
    $('connection-status').textContent = errorText(e);
}
finally {
    btn.disabled = keyConfigured;
} };
$('forget').onclick = async () => { try {
    await api.clearKey();
    showConnection(false);
    $('connection-status').textContent = '密钥已移除。';
}
catch (e) {
    $('connection-status').textContent = errorText(e);
} };
preferences.onclose = () => { $<HTMLInputElement>('key').value = ''; };
const storage = $<HTMLDialogElement>('storage');
let totalCache = 0;
async function cacheStats() { const b = $<HTMLButtonElement>('clear-cache'); b.disabled = true; try {
    const s = await api.cacheStats();
    totalCache = s.images + s.metadata;
    $('cache-total').textContent = bytes(totalCache);
    $('image-size').textContent = bytes(s.images);
    $('metadata-size').textContent = bytes(s.metadata);
    b.disabled = totalCache === 0;
    b.textContent = totalCache ? '清理缓存' : '无需清理';
}
catch (e) {
    $('cache-total').textContent = '暂不可用';
    $('cache-status').textContent = errorText(e);
} }
$('cache').onclick = () => { storage.showModal(); $('cache-status').textContent = ''; void cacheStats(); };
$('close-cache').onclick = () => storage.close();
$('clear-cache').onclick = async () => { const b = $<HTMLButtonElement>('clear-cache'); b.disabled = true; b.textContent = '正在清理…'; try {
    const r = await api.clearCache();
    localRestored = false;
    $('cache-status').textContent = `已释放 ${bytes(r.freed)}${r.failed ? `，${r.failed} 个文件未清理，请稍后重试` : '，照片和密钥已保留'}。`;
    await cacheStats();
}
catch (e) {
    $('cache-status').textContent = errorText(e);
    b.disabled = false;
    b.textContent = '重试清理';
} };
document.querySelector('#app')!.insertAdjacentHTML('beforeend', `<dialog id="collection-dialog" class="sheet" aria-labelledby="collection-heading"><div class="sheet-heading"><h2 id="collection-heading">导入 Collection</h2><button id="close-collection" class="icon" aria-label="关闭导入">${icon('close')}</button></div><p>把喜欢的 Unsplash 合集带进图库。</p><form id="collection-form"><label for="collection-value">合集链接或编号</label><input id="collection-value" maxlength="1000" placeholder="https://unsplash.com/collections/…" autocomplete="off"><p class="hint">只读取公开合集，不复制到本地；已导入的合集会保留在此处。</p><button id="import-collection" class="primary">导入并浏览</button></form><p id="collection-status" role="status"></p><div id="collection-list" class="choice-list"></div></dialog><dialog id="topic-dialog" class="sheet" aria-labelledby="topic-heading"><div class="sheet-heading"><h2 id="topic-heading">发现专题</h2><button id="close-topics" class="icon" aria-label="关闭专题">${icon('close')}</button></div><form id="topic-form"><label for="topic-query">查找专题</label><input id="topic-query" placeholder="筛选名称，或输入英文 slug 如 nature" maxlength="100"><p class="hint">名称筛选已加载的官方专题；也可输入英文 slug 并按回车打开。</p></form><div id="topic-list" class="choice-list"></div><button id="more-topics" class="quiet">加载更多专题</button><p id="topic-status" role="status"></p></dialog>`);
const collectionDialog = $<HTMLDialogElement>('collection-dialog'), topicDialog = $<HTMLDialogElement>('topic-dialog');
$('topics').textContent='发现';
$('topic-heading').textContent='发现下一片风景';
$('collection-heading').textContent='我的合集';
$('group-title').insertAdjacentHTML('afterend','<button id="clear-discovery" class="text hidden">清除筛选</button>');
$('topic-form').insertAdjacentHTML('beforebegin',`<form id="discovery-form"><fieldset><legend>主题</legend><div class="discovery-options">${themes.map((item,i)=>`<label class="discovery-chip"><input type="radio" name="discovery-theme" value="${item.id}" ${i===0?'checked':''}><span>${item.label}</span></label>`).join('')}</div></fieldset><fieldset><legend>颜色</legend><div class="discovery-options">${colors.map((item,i)=>`<label class="discovery-chip color-chip"><input type="radio" name="discovery-color" value="${item.id}" ${i===0?'checked':''}><span><i style="background:${item.hex}" aria-hidden="true"></i>${item.label}</span></label>`).join('')}</div></fieldset><fieldset><legend>画幅</legend><div class="discovery-options">${orientations.map((item,i)=>`<label class="discovery-chip"><input type="radio" name="discovery-orientation" value="${item.id}" ${i===0?'checked':''}><span>${item.label}</span></label>`).join('')}</div></fieldset><p class="hint">主题、颜色与画幅可组合，只在开始浏览后加载照片。</p><div class="discovery-actions"><button type="button" id="discover-collections" class="quiet">我的合集</button><button type="submit" class="primary">开始发现</button></div></form><h3 class="discovery-subheading">Unsplash 官方专题</h3>`);
function startDiscovery(nextQuery:string,filters:SearchFilters,title:string) {
    rememberView();const previous=views.get(title?'discover':'online');
    const restored=previous?.photos.length && previous.query===nextQuery && previous.filters.color===filters.color && previous.filters.orientation===filters.orientation ? previous : undefined;
    requestId++;section='online';activeGroup=null;query=nextQuery;searchFilters={...filters};discoveryTitle=title;
    onlinePhotos=restored?.photos||[];page=restored?.page||1;hasMore=restored?.hasMore||false;loading=!restored;searchOpen=false;
    $<HTMLInputElement>('query').value=nextQuery;
    if(topicDialog.open)topicDialog.close();
    paint();window.scrollTo({top:restored?.y||0,behavior:'instant'});if(!restored)void load(false,true);
}
$('discovery-form').onsubmit=event=>{
    event.preventDefault();
    const selected=(name:string)=>document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)!.value;
    const next=discoverySelection(selected('discovery-theme'),selected('discovery-color'),selected('discovery-orientation'));
    startDiscovery(next.query,next.filters,next.title);
};
$('clear-discovery').onclick=()=>startDiscovery('',{color:'',orientation:'landscape'},'');
mountDiscoveryFeedback($('discovery-form'));
$('discover-collections').onclick=()=>{topicDialog.close();void showCollections();};
function browseGroup(group: Group) { switchSection('online', group); }
function groupButton(group: Group, count: number) { return `<button class="choice" data-group="${escape(group.id)}"><span><strong>${escape(group.title)}</strong><small>${group.kind === 'topic' ? 'Topic' : 'Collection'}</small></span><span>${count} 张</span></button>`; }
let importedGroups: Topic[] = [];
let disposeCollectionImages:(()=>void)|undefined, disposeCollectionMetadata:(()=>void)|undefined, collectionGeneration=0;
collectionDialog.addEventListener('close',()=>{if(collectionDialog.open)return;collectionGeneration++;disposeCollectionImages?.();disposeCollectionMetadata?.();});
function paintCollections() {
    disposeCollectionImages?.();disposeCollectionMetadata?.();
    $('collection-list').innerHTML=importedGroups.length?importedGroups.map(c=>{
        const cover=safeCollectionCover(c.cover);
        return `<button class="collection-card" data-group="${escape(c.id)}" ${c.cover===undefined?'data-needs-cover':''} aria-label="浏览合集 ${escape(c.title)}"><span class="collection-art">${cover?`<img data-src="${escape(displayImage(cover,false,saveData))}" data-alt="${escape(c.title)}" alt="" decoding="async">`:'<span class="collection-placeholder">合集</span>'}</span><span class="collection-info"><strong>${escape(c.title)}</strong><small>${c.count} 张照片</small></span></button>`;
    }).join(''):'<p class="hint">还没有合集，导入 Unsplash Collection 链接或编号，把喜欢的风景留在这里。</p>';
    const images=mountLazyImages($('collection-list'));disposeCollectionImages=images;
    disposeCollectionMetadata=mountCollectionCovers(collectionDialog,id=>api.collectionCover(id),(card,url)=>{
        const group=importedGroups.find(c=>c.id===card.dataset.group);if(group)group.cover=url;
        const safe=safeCollectionCover(url);if(!safe)return;
        const image=document.createElement('img');image.dataset.src=displayImage(safe,false,saveData);image.dataset.alt=group?.title||'合集';image.alt='';image.decoding='async';
        card.querySelector('.collection-art')!.replaceChildren(image);images.observe();
    });
}
async function showCollections() { if(!collectionDialog.open)collectionDialog.showModal(); const generation=++collectionGeneration; $('collection-status').textContent = ''; try {
    const groups = await api.collections();
    if(generation!==collectionGeneration || !collectionDialog.open)return;
    importedGroups=groups;
    paintCollections();
}
catch (e) {
    if(generation!==collectionGeneration || !collectionDialog.open)return;
    $('collection-status').textContent = errorText(e);
    showNetworkFailure(errorText(e), () => void showCollections());
} }
$('collections').onclick = () => void showCollections();
$('close-collection').onclick = () => collectionDialog.close();
$('collection-list').onclick = e => { const button = (e.target as HTMLElement).closest<HTMLElement>('[data-group]'); const c = importedGroups.find(g => g.id === button?.dataset.group); if (c) {
    collectionDialog.close();
    browseGroup({ kind: 'collection', ...c });
} };
$('collection-form').onsubmit = async (e) => { e.preventDefault(); const generation=collectionGeneration; const button = $<HTMLButtonElement>('import-collection'); button.disabled = true; $('collection-status').textContent = '正在读取合集…'; try {
    const c = await api.importCollection($<HTMLInputElement>('collection-value').value);
    if(!collectionDialog.open || generation!==collectionGeneration)return;
    collectionDialog.close();
    browseGroup({ kind: 'collection', ...c });
}
catch (e) {
    if(!collectionDialog.open || generation!==collectionGeneration)return;
    $('collection-status').textContent = errorText(e);
    showNetworkFailure(errorText(e), () => $<HTMLFormElement>('collection-form').requestSubmit());
}
finally {
    button.disabled = false;
} };
let topicPage = 0, loadedTopics: Topic[] = [], topicsBusy = false;
function paintTopics() { const query = $<HTMLInputElement>('topic-query').value.trim().toLowerCase(); const filtered = loadedTopics.filter(t => `${t.title} ${t.id}`.toLowerCase().includes(query)); $('topic-list').innerHTML = filtered.map(t => groupButton({ kind: 'topic', ...t }, t.count)).join(''); if (!filtered.length && loadedTopics.length)
    $('topic-status').textContent = '已加载的专题中没有匹配项。可加载更多，或用英文 slug 直接打开。';
else
    $('topic-status').textContent = ''; }
async function getTopics() { if (topicsBusy)
    return; topicsBusy = true; const button = $<HTMLButtonElement>('more-topics'); button.disabled = true; $('topic-status').textContent = '正在读取专题…'; try {
    const result = await api.topics(topicPage + 1);
    topicPage++;
    loadedTopics.push(...result.filter(t => !loadedTopics.some(old => old.id === t.id)));
    paintTopics();
    button.classList.toggle('hidden', result.length < 30);
}
catch (e) {
    if(!topicDialog.open)return;
    $('topic-status').textContent = errorText(e);
    showNetworkFailure(errorText(e), () => void getTopics());
}
finally {
    topicsBusy = false;
    button.disabled = false;
} }
$('topics').onclick = () => { topicDialog.showModal(); if (!loadedTopics.length)
    void getTopics(); };
$('close-topics').onclick = () => topicDialog.close();
$('more-topics').onclick = () => void getTopics();
$('topic-query').oninput = paintTopics;
$('topic-form').onsubmit = e => { e.preventDefault(); const value = $<HTMLInputElement>('topic-query').value.trim(); const topic = loadedTopics.find(t => t.id === value || t.title.toLowerCase() === value.toLowerCase()); if (topic || /^[\w-]{1,100}$/.test(value)) {
    topicDialog.close();
    browseGroup({ kind: 'topic', id: topic?.id || value, title: topic?.title || value });
}
else
    $('topic-status').textContent = '请输入英文专题 slug，或点击搜索结果。'; };
$('topic-list').onclick = e => { const button = (e.target as HTMLElement).closest<HTMLElement>('[data-group]'); const topic = loadedTopics.find(t => t.id === button?.dataset.group); if (topic) {
    topicDialog.close();
    browseGroup({ kind: 'topic', ...topic });
} };
document.querySelector('#app')!.insertAdjacentHTML('beforeend', `<dialog id="network-dialog" class="sheet network-sheet" aria-labelledby="network-heading" aria-describedby="network-description"><div class="network-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 8-2M9 16a5 5 0 0 1 4-1M3 3l18 18"></path><circle cx="12" cy="20" r="1"></circle></svg></div><h2 id="network-heading">暂时连接不上远方</h2><p id="network-description"></p><p id="network-detail" class="hint"></p><div class="network-actions"><button id="network-later" class="quiet">稍后</button><button id="network-retry" class="primary">重试</button></div></dialog>`);
const networkDialog = $<HTMLDialogElement>('network-dialog');
let networkRetry: (() => void) | null = null;
function showNetworkFailure(message: string, retry: () => void) {
    const description = networkNotice(message);
    if (!description) return;
    networkRetry = retry;
    $('network-description').textContent = description;
    $('network-detail').textContent = message;
    if (!networkDialog.open) networkDialog.showModal();
}
$('network-later').onclick = () => networkDialog.close();
$('network-retry').onclick = () => { const retry = networkRetry; networkDialog.close(); retry?.(); };
networkDialog.onclose = () => { if (!networkDialog.open) networkRetry = null; };
window.addEventListener('offline', () => { if (section === 'online') showNetworkFailure('网络暂时不可用', () => void load(false, true)); });
const updateAppearance = api ? mountAppearance(api) : undefined;
$('settings-title').textContent = '设置';
$('settings').setAttribute('aria-label', '设置');
$('settings').title = '设置';
function applyTheme(theme: SystemTheme) { updateAppearance?.(theme); refreshEmptyHint(); $('search').classList.toggle('hidden', section !== 'online' || !searchOpen); }
function handleCommand(command: string) {
    if (command === 'directory') { switchSection('local'); $('directory').click(); }
    else if (command === 'settings') $('settings').click();
    else if (command === 'save' && preview.isOpen) void preview.save();
    else if (command === 'save-as' && preview.isOpen) void preview.save(true);
    else if (command === 'search') { if (section !== 'online') switchSection('online'); searchOpen = true; paint(); $('open-search').setAttribute('aria-expanded', 'true'); const query = $<HTMLInputElement>('query'); query.focus(); query.select(); }
    else if (command === 'close') { if (preview.isOpen) void preview.close(); else if (api) void api.windowControl('close').catch(e => status(errorText(e), true)); }
    else if (command === 'shortcuts') openShortcuts();
}
// Windows has no native menu, so mirror the macOS menu commands with Ctrl shortcuts.
// macOS dispatches the same commands from its native menu (Cmd), so this layer stays off there.
document.addEventListener('keydown', event => {
    if (document.documentElement.dataset.platform === 'macos') return;
    if (!event.ctrlKey || event.metaKey || event.altKey) return;
    if (!['KeyO', 'KeyS', 'KeyF', 'KeyW', 'Comma'].includes(event.code)) return;
    if ([...document.querySelectorAll('dialog')].some(d => d.open && d.id !== 'preview')) return;
    event.preventDefault();
    if (event.code === 'KeyW') { handleCommand('close'); return; }
    if (preview.isOpen) { if (event.code === 'KeyS') handleCommand(event.shiftKey ? 'save-as' : 'save'); return; }
    if (event.code === 'KeyO') handleCommand('directory');
    else if (event.code === 'Comma') handleCommand('settings');
    else if (event.code === 'KeyF') handleCommand('search');
});
mountGuide();
paint();
if (!api) {
    status('请从 WBSplash 桌面应用打开此界面，浏览器预览无法访问系统功能。', true);
}
else {
    mountUpdater(api);
    void api.theme().then(applyTheme).catch(e => status(errorText(e), true));
    api.onTheme(applyTheme);
    api.onCommand(handleCommand);
    void api.connection().then(c => { if (c.configured)
        void load();
    else {
        status('还未连接 Unsplash。点击右上角连接设置，或先浏览本地照片。');
    } }).catch(e => status(errorText(e), true));
}
