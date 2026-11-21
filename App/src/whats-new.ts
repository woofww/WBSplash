import releaseNotes from '../../Doc/Release-notes.md?raw';
import { releaseHighlights } from './release-notes';
import './whats-new.css';

export function mountWhatsNew(version: string) {
    const seenKey = 'wbsplash.seenRelease';
    let pending = true;
    try { pending = localStorage.getItem(seenKey) !== version; } catch {}
    const preferences = document.getElementById('preferences')!;
    preferences.insertAdjacentHTML('beforeend', '<button id="view-release" class="text release-link">查看本次更新</button>');
    document.getElementById('app')!.insertAdjacentHTML('beforeend', `<dialog id="whats-new" class="sheet release-sheet" aria-labelledby="release-title" aria-describedby="release-intro"><div class="release-top"><span class="release-label">WBSplash · 本次更新</span><button id="close-release" class="icon" aria-label="关闭更新说明">×</button></div><div class="release-art" aria-hidden="true"><span class="release-orbit"></span><div class="release-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><span>下一片风景</span><span class="release-caret"></span></div></div><span id="release-version" class="release-version"></span><h2 id="release-title">让搜索，安静一点。</h2><p id="release-intro">收起多余的边框，把注意力还给风景。</p><ul id="release-highlights" class="release-highlights"></ul><div class="release-bottom"><span>小小更新，慢慢变好。</span><button id="start-release" class="primary">开始浏览</button></div></dialog>`);
    const dialog = document.getElementById('whats-new') as HTMLDialogElement;
    document.getElementById('release-title')!.textContent = releaseNotes.split(/\r?\n/)[0].split('｜')[1]?.trim() || '本次更新';
    document.querySelector('.release-art')!.innerHTML = '<span class="release-photo-back"></span><div class="release-photo-front"><svg viewBox="0 0 180 100" fill="none"><circle cx="133" cy="27" r="10"/><path d="m0 100 57-65 42 49 28-32 53 48Z"/></svg><span class="release-photo-focus"></span></div><span class="release-photo-note">停留一秒，靠近一点</span>';
    document.querySelector('.release-art')!.classList.add('release-art-photos');
    document.querySelector('.release-photo-note')!.textContent = '按颜色发现，把合集留在眼前';
    document.querySelector('.release-art')!.insertAdjacentHTML('beforeend','<span class="release-palette"><i></i><i></i><i></i></span>');
    document.getElementById('release-intro')!.textContent = '从一抹颜色，找到下一片风景。';
    document.getElementById('release-version')!.textContent = `版本 ${version}`;
    for (const highlight of releaseHighlights(releaseNotes)) {
        const item = document.createElement('li'); item.textContent = highlight;
        document.getElementById('release-highlights')!.append(item);
    }
    const open = () => { if (!dialog.open) dialog.showModal(); };
    document.getElementById('view-release')!.onclick = open;
    const close = () => dialog.close();
    document.getElementById('close-release')!.onclick = close;
    document.getElementById('start-release')!.onclick = close;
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
