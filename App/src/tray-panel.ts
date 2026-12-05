import './tray-panel.css';
import './desktop';
import type { Photo } from './types';

// Menu-bar popover: one-click wallpaper changes plus the rotation schedule,
// mirroring menu-bar wallpaper apps. Data comes from the tray-panel-data
// operation (favorites first, then the local library).
const api = window.desktop;
const root = document.getElementById('panel')!;
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);

root.innerHTML = `
<section class="panel" aria-label="WBSplash 菜单栏面板">
  <header class="panel-head">
    <div><strong>WBSplash</strong><span id="panel-status" role="status" aria-live="polite">点一张照片即可设为壁纸</span></div>
    <button id="panel-random" class="panel-primary">随机一张</button>
  </header>
  <div id="panel-grid" class="panel-grid" role="group" aria-label="可设为壁纸的照片"></div>
  <p id="panel-empty" class="panel-empty hidden">还没有可轮换的照片。先在主窗口收藏几张，或打开本地图库。</p>
  <div class="panel-rotate">
    <div><strong>自动轮换</strong><span>从收藏与本地图库随机挑选</span></div>
    <input id="panel-rotate" type="checkbox" role="switch" aria-label="自动轮换壁纸">
  </div>
  <div class="panel-intervals" role="group" aria-label="轮换间隔">
    <button data-hours="1">每小时</button><button data-hours="6">每 6 小时</button><button data-hours="24">每天</button>
  </div>
  <footer class="panel-foot">
    <button id="panel-open">打开 WBSplash</button>
    <button id="panel-settings">设置</button>
    <button id="panel-quit">退出</button>
  </footer>
</section>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const grid = $('panel-grid'), statusEl = $('panel-status');
let photos: Photo[] = [];
let rotate = { enabled: false, intervalHours: 24, lastId: '' };
let busy = false;

function paint() {
    grid.innerHTML = photos.map((p, i) => `<button class="panel-photo${p.id === rotate.lastId ? ' current' : ''}" data-index="${i}" title="${escape(p.title || '照片')}" aria-label="设为壁纸：${escape(p.title || '照片')}"><img src="${escape(p.thumb)}" alt="" loading="lazy">${p.id === rotate.lastId ? '<span>当前壁纸</span>' : ''}</button>`).join('');
    $('panel-empty').classList.toggle('hidden', photos.length > 0);
    $<HTMLInputElement>('panel-rotate').checked = rotate.enabled;
    document.querySelectorAll<HTMLButtonElement>('.panel-intervals button').forEach(b => {
        const active = Number(b.dataset.hours) === rotate.intervalHours;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
    });
}

async function load() {
    try {
        const data = await api.trayPanelData();
        photos = data.photos;
        rotate = data.rotate;
        paint();
    } catch (e) {
        statusEl.textContent = errorText(e);
    }
}

async function applyRotate() {
    try {
        rotate = await api.trayRotateConfig($<HTMLInputElement>('panel-rotate').checked, rotate.intervalHours);
        statusEl.textContent = rotate.enabled ? '已开启自动轮换' : '已关闭自动轮换';
        paint();
    } catch (e) {
        statusEl.textContent = errorText(e);
        paint();
    }
}

grid.onclick = async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.panel-photo');
    if (!button || busy) return;
    const photo = photos[Number(button.dataset.index)];
    if (!photo) return;
    busy = true;
    statusEl.textContent = '正在设置壁纸…';
    try {
        await api.traySetWallpaper(photo.id);
        rotate = { ...rotate, lastId: photo.id };
        statusEl.textContent = '已设为桌面壁纸';
        paint();
    } catch (e) {
        statusEl.textContent = errorText(e);
    } finally {
        busy = false;
    }
};

$('panel-random').onclick = async () => {
    if (busy) return;
    busy = true;
    statusEl.textContent = '正在随机挑选…';
    try {
        const result = await api.trayRandom();
        rotate = { ...rotate, lastId: result.id };
        statusEl.textContent = '已换上新壁纸';
        paint();
    } catch (e) {
        statusEl.textContent = errorText(e);
    } finally {
        busy = false;
    }
};

$<HTMLInputElement>('panel-rotate').onchange = () => { void applyRotate(); };
document.querySelectorAll<HTMLButtonElement>('.panel-intervals button').forEach(b => {
    b.onclick = () => {
        rotate = { ...rotate, intervalHours: Number(b.dataset.hours) };
        void applyRotate();
    };
});
$('panel-open').onclick = () => { void api.trayOpenMain(); };
$('panel-settings').onclick = () => { void api.trayOpenSettings(); };
$('panel-quit').onclick = () => { void api.trayQuit(); };
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') void api.trayHidePanel();
});
window.addEventListener('focus', () => { void load(); });
api.onWallpaperChanged(() => { void load(); });
api.onTheme(theme => {
    document.documentElement.dataset.theme = theme.dark ? 'dark' : 'light';
    if (theme.accent) document.documentElement.style.setProperty('--accent', theme.accent);
    if (theme.onAccent) document.documentElement.style.setProperty('--on-accent', theme.onAccent);
});
void load();
