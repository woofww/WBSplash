import './guide.css';

// First-run guide + keyboard shortcut cheat sheet. Shortcuts are only useful
// when people can discover them: a three-step primer on first launch, a
// cheat sheet on "?" (also in Settings and the macOS Help menu), and a hint
// line in the empty gallery state.
const isMac = () => document.documentElement.dataset.platform === 'macos';
const mod = () => (isMac() ? '⌘' : 'Ctrl');
const kbd = (label: string) => `<kbd>${label}</kbd>`;
const combo = (...keys: string[]) => keys.map(kbd).join('<span class="guide-plus" aria-hidden="true">+</span>');
const modCombo = (...keys: string[]) => combo(mod(), ...keys);
const alt = (...keys: string[]) => keys.map(kbd).join('<span class="guide-plus" aria-hidden="true">/</span>');

type ShortcutGroup = { title: string; rows: [string, string][] };
const shortcutGroups = (): ShortcutGroup[] => [
    {
        title: '浏览图库',
        rows: [
            [alt('←', '→', '↑', '↓'), '在照片之间移动'],
            [combo('Enter'), '打开预览'],
            [combo('F'), '收藏或取消收藏'],
            [alt('Home', 'End'), '第一张 / 最后一张'],
        ],
    },
    {
        title: '预览照片',
        rows: [
            [alt('←', '→'), '上一张 / 下一张'],
            [combo('Esc'), '关闭预览，回到图库'],
            [modCombo('S'), '保存原图'],
            [modCombo('Shift', 'S'), '另存为…'],
        ],
    },
    {
        title: '文件与窗口',
        rows: [
            [modCombo('O'), '打开文件夹'],
            [modCombo('F'), '搜索照片'],
            [modCombo(','), '打开设置'],
            [modCombo('W'), isMac() ? '关闭窗口' : '关闭预览或窗口'],
            [combo('?'), '打开本速查'],
        ],
    },
];

const steps = () => [
    {
        title: '打开与浏览',
        body: `按 ${modCombo('O')} 打开一个图片文件夹，或在「精选」里发现新风景。照片排好之后，用方向键 ${alt('←', '→', '↑', '↓')} 在它们之间移动。`,
    },
    {
        title: '看照片，留收藏',
        body: `按 ${combo('Enter')} 打开预览，预览里用 ${alt('←', '→')} 切换照片；看到喜欢的，按 ${combo('F')} 收藏。按 ${combo('Esc')} 回到图库，${combo('Home')} 和 ${combo('End')} 可以跳到第一张和最后一张。`,
    },
    {
        title: '快捷键随时查',
        body: `保存、搜索、设置都有快捷键。记不住没关系：随时按 ${combo('?')} 打开速查，设置里也有入口。`,
    },
];

let shortcutsDialog: HTMLDialogElement | undefined;
let shortcutsOpener: HTMLElement | null = null;

export function openShortcuts() {
    if (!shortcutsDialog || shortcutsDialog.open) return;
    // Platform arrives with the async theme, so render the modifier keys at
    // open time rather than baking them in at mount.
    document.getElementById('shortcut-groups')!.innerHTML = shortcutGroups().map(group => `<section class="guide-group"><h3>${group.title}</h3><dl>${group.rows.map(([keys, desc]) => `<div class="guide-row"><dt>${keys}</dt><dd>${desc}</dd></div>`).join('')}</dl></section>`).join('');
    shortcutsOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    shortcutsDialog.showModal();
}

export function emptyShortcutHint() {
    return `按 ${modCombo('O')} 打开文件夹 · 按 ${combo('?')} 查看快捷键`;
}

// The first paint can precede the theme, so refresh the hint once the
// platform is known.
export function refreshEmptyHint() {
    const hint = document.querySelector('.empty-hint');
    if (hint) hint.innerHTML = emptyShortcutHint();
}

export function mountGuide() {
    const app = document.getElementById('app')!;
    app.insertAdjacentHTML('beforeend', `
<dialog id="shortcuts" class="sheet guide-sheet" aria-modal="true" aria-labelledby="shortcuts-title">
  <div class="sheet-heading"><h2 id="shortcuts-title">键盘快捷键</h2><button id="close-shortcuts" class="icon" aria-label="关闭快捷键速查">×</button></div>
  <p>不用记，忘了就按 ${combo('?')} 回来看看。</p>
  <div id="shortcut-groups"></div>
</dialog>
<dialog id="onboarding" class="sheet guide-sheet" aria-modal="true" aria-labelledby="guide-title">
  <div class="guide-top"><span class="guide-label">新手引导</span><button id="close-guide" class="icon" aria-label="关闭引导">×</button></div>
  <div class="guide-step" aria-live="polite">
    <h2 id="guide-title"></h2>
    <p id="guide-body"></p>
  </div>
  <div class="guide-progress"><span class="guide-dots" aria-hidden="true"><i></i><i></i><i></i></span><span id="guide-count"></span></div>
  <div class="guide-actions">
    <button id="guide-skip" class="quiet">跳过</button>
    <button id="guide-cheatsheet" class="text hidden">先看快捷键速查</button>
    <span class="guide-nav"><button id="guide-prev" class="quiet">上一步</button><button id="guide-next" class="primary" autofocus>下一步</button></span>
  </div>
</dialog>`);

    shortcutsDialog = document.getElementById('shortcuts') as HTMLDialogElement;
    document.getElementById('close-shortcuts')!.onclick = () => shortcutsDialog!.close();
    shortcutsDialog.addEventListener('close', () => {
        if (shortcutsOpener?.isConnected) shortcutsOpener.focus({ preventScroll: true });
        shortcutsOpener = null;
    });

    const preferences = document.getElementById('preferences') as HTMLDialogElement;
    preferences.insertAdjacentHTML('beforeend', `<div class="browse-setting guide-setting"><div><strong>键盘快捷键</strong><p class="hint">按 ? 也可随时打开速查；新手引导可以重看。</p></div><span class="guide-setting-actions"><button id="replay-guide" class="quiet" type="button">重看引导</button><button id="open-shortcuts" class="quiet" type="button">查看快捷键</button></span></div>`);
    document.getElementById('open-shortcuts')!.onclick = () => openShortcuts();

    document.addEventListener('keydown', event => {
        if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('input,textarea,select,[contenteditable]')) return;
        if (shortcutsDialog?.open) { event.preventDefault(); shortcutsDialog.close(); return; }
        if (document.querySelector('dialog[open]')) return;
        event.preventDefault();
        openShortcuts();
    });

    const guide = document.getElementById('onboarding') as HTMLDialogElement;
    const seenKey = 'wbsplash.onboarding.v1';
    let pending = true;
    try { pending = localStorage.getItem(seenKey) !== 'done'; } catch {}
    let step = 0;
    const paintStep = () => {
        const guideSteps = steps();
        document.getElementById('guide-title')!.textContent = guideSteps[step].title;
        document.getElementById('guide-body')!.innerHTML = guideSteps[step].body;
        document.getElementById('guide-count')!.textContent = `第 ${step + 1} 步，共 ${guideSteps.length} 步`;
        guide.querySelectorAll('.guide-dots i').forEach((dot, i) => dot.classList.toggle('active', i === step));
        document.getElementById('guide-prev')!.classList.toggle('hidden', step === 0);
        document.getElementById('guide-cheatsheet')!.classList.toggle('hidden', step !== guideSteps.length - 1);
        document.getElementById('guide-next')!.textContent = step === guideSteps.length - 1 ? '开始使用' : '下一步';
        const region = guide.querySelector<HTMLElement>('.guide-step')!;
        region.classList.remove('guide-step-in');
        void region.offsetWidth;
        region.classList.add('guide-step-in');
    };
    const openGuide = () => { step = 0; paintStep(); if (!guide.open) guide.showModal(); };
    document.getElementById('guide-next')!.onclick = () => { if (step < steps().length - 1) { step++; paintStep(); } else guide.close(); };
    document.getElementById('guide-prev')!.onclick = () => { if (step > 0) { step--; paintStep(); } };
    document.getElementById('guide-skip')!.onclick = () => guide.close();
    document.getElementById('close-guide')!.onclick = () => guide.close();
    document.getElementById('guide-cheatsheet')!.onclick = () => { guide.close(); openShortcuts(); };
    document.getElementById('replay-guide')!.onclick = () => { if (preferences.open) preferences.close(); openGuide(); };
    guide.addEventListener('keydown', event => {
        if (event.key === 'ArrowRight' && step < steps().length - 1) { event.preventDefault(); step++; paintStep(); }
        else if (event.key === 'ArrowLeft' && step > 0) { event.preventDefault(); step--; paintStep(); }
    });
    guide.addEventListener('close', () => {
        if (guide.open) return;
        pending = false;
        try { localStorage.setItem(seenKey, 'done'); } catch {}
    });
    // Same courtesy as the what's-new sheet: never interrupt another modal,
    // open once the way is clear.
    let platformWaits = 0;
    let tryOpen = () => {
        // Native smoke drives the UI programmatically; the first-run guide
        // must not auto-open there (its modal would block hover checks).
        // Manual replay from Settings still works, and the seen flag is
        // left untouched so real first runs still get the guide.
        if ((window as unknown as { __WBSPLASH_NATIVE_SMOKE__?: boolean }).__WBSPLASH_NATIVE_SMOKE__) { pending = false; return; }
        if (!pending || document.querySelector('dialog[open]')) return;
        // The platform arrives with the async theme; wait briefly so the
        // guide shows the right modifier keys, but never block forever.
        if (!document.documentElement.dataset.platform && platformWaits++ < 60) { setTimeout(tryOpen, 50); return; }
        openGuide();
    };
    document.addEventListener('close', event => { if (event.target !== guide) queueMicrotask(tryOpen); }, true);
    queueMicrotask(tryOpen);
}
