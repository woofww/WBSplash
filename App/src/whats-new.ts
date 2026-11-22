import releaseNotes from '../../Doc/Release-notes.md?raw';
import { releaseHighlights } from './release-notes';
import './whats-new.css';

export function mountWhatsNew(version: string) {
    const seenKey = 'wbsplash.seenRelease';
    let pending = true;
    try { pending = localStorage.getItem(seenKey) !== version; } catch {}
    const preferences = document.getElementById('preferences') as HTMLDialogElement;
    preferences.insertAdjacentHTML('beforeend', '<button id="view-release" class="text release-link">查看本次更新</button>');
    const landscape = '<svg viewBox="0 0 180 100" fill="none"><circle cx="137" cy="26" r="10"/><path d="m0 100 53-65 43 47 31-33 53 51Z"/><path d="M0 84c40-12 70 22 110 5s50-18 70-7v18H0Z"/></svg>';
    const pixels = '<svg class="release-pixels" viewBox="0 0 180 100"><path fill="#b3cbd0" d="M0 0h90v100H0z"/><path fill="#789baa" d="M0 60h20V40h20V20h20v20h20v20h10v40H0z"/><path fill="#527989" d="M0 80h40V60h20v20h30v20H0z"/></svg>';
    document.getElementById('app')!.insertAdjacentHTML('beforeend', `<dialog id="whats-new" class="sheet release-sheet" aria-labelledby="release-title" aria-describedby="release-intro">
      <div class="release-top"><span class="release-label">WBSplash · 本次更新</span><button id="close-release" class="icon" aria-label="关闭更新说明">×</button></div>
      <div class="release-art release-focus-art" aria-hidden="true"><div class="release-window release-focus-window">${landscape}${pixels}<span class="release-focus-divider"></span></div><div class="release-focus-labels"><span>即刻可见</span><span>自动清晰</span></div></div>
      <span id="release-version" class="release-version"></span><h2 id="release-title"></h2><p id="release-intro">从第一眼，到每一处细节。不必再点一次高清。</p><ul id="release-highlights" class="release-highlights"></ul>
      <div class="release-bottom"><span>清晰度跟上，风景不打断。</span><div class="release-actions"><button id="release-preview" class="quiet">试试清晰预览</button><button id="start-release" class="primary">开始体验</button></div></div></dialog>`);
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
