import releaseNotes from '../../Doc/Release-notes.md?raw';
import { releaseHighlights } from './release-notes';
import './whats-new.css';
import { mountRoadmap } from './roadmap';

export function mountWhatsNew(version: string) {
    const seenKey = 'wbsplash.seenRelease';
    let pending = true;
    try { pending = localStorage.getItem(seenKey) !== version; } catch {}
    const preferences = document.getElementById('preferences') as HTMLDialogElement;
    preferences.insertAdjacentHTML('beforeend','<div class="update-links" role="group" aria-label="版本与计划"><button id="view-release" class="update-link"><span><strong>查看本次更新</strong><small id="current-release-label"></small></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button></div>');
    document.getElementById('current-release-label')!.textContent=`版本 ${version} 的新变化`;
    mountRoadmap(preferences.querySelector<HTMLElement>('.update-links')!, version);
    const landscape = '<svg viewBox="0 0 180 100" fill="none"><circle cx="137" cy="26" r="10"/><path d="m0 100 53-65 43 47 31-33 53 51Z"/><path d="M0 84c40-12 70 22 110 5s50-18 70-7v18H0Z"/></svg>';
    document.getElementById('app')!.insertAdjacentHTML('beforeend', `<dialog id="whats-new" class="sheet release-sheet" aria-labelledby="release-title" aria-describedby="release-intro">
      <div class="release-top"><span class="release-label">WBSplash · 本次更新</span><button id="close-release" class="icon" aria-label="关闭更新说明">×</button></div>
      <div class="release-art release-motion-art" aria-hidden="true"><div class="release-window release-motion-window"><span class="release-card c1"></span><span class="release-card c2"></span><span class="release-card c3"></span><span class="release-card c4"></span><span class="release-key k-f">F</span><span class="release-key k-q">?</span><span class="release-key k-arrow">→</span></div><div class="release-photo-note"><span>指尖所至</span><b>风景随行。</b><span>键盘 · 动效 · 引导</span></div></div>
      <span id="release-version" class="release-version"></span><h2 id="release-title"></h2><p id="release-intro">遇见喜欢的照片，随时回来看看。</p><ul id="release-highlights" class="release-highlights"></ul>
      <div class="release-bottom"><span>把喜欢的风景留给自己。</span><div class="release-actions"><button id="release-preview" class="quiet">看看照片详情</button><button id="start-release" class="primary">开始体验</button></div></div></dialog>`);
    const dialog = document.getElementById('whats-new') as HTMLDialogElement;
    document.getElementById('release-title')!.textContent = releaseNotes.split(/\r?\n/)[0].split('｜')[1]?.trim() || '本次更新';
    document.getElementById('release-version')!.textContent = `版本 ${version}`;
    for (const highlight of releaseHighlights(releaseNotes)) {
        const item = document.createElement('li'); item.textContent = highlight;
        document.getElementById('release-highlights')!.append(item);
    }
    const loadedPhoto = () => document.querySelector<HTMLButtonElement>('#grid .photo:has(img[data-image-state=loaded])');
    const open = () => { document.getElementById('release-preview')!.classList.toggle('hidden',!loadedPhoto()); if (!dialog.open) dialog.showModal(); };
    document.getElementById('view-release')!.onclick = open;
    const close = () => dialog.close();
    document.getElementById('close-release')!.onclick = close;
    document.getElementById('start-release')!.onclick = close;
    document.getElementById('release-preview')!.onclick = () => {
        close();
        if (preferences.open) preferences.close();
        loadedPhoto()?.click();
    };
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        pending = false;
        try { localStorage.setItem(seenKey, version); } catch {}
    });
    const tryOpen = () => { if (pending && !document.querySelector('dialog[open]')) open(); };
    // Wait for another modal to close rather than interrupting a file or settings task.
    document.addEventListener('close', event => { if (event.target !== dialog) queueMicrotask(tryOpen); }, true);
    queueMicrotask(tryOpen);
}
