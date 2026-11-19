// One request per approach to the bottom; a failure pauses until a deliberate action.
export function mountScrollLoading(target: HTMLElement, enabled: () => boolean, ready: () => boolean, load: () => Promise<void>) {
    let near = false, busy = false, paused = false;
    const check = async () => {
        if (!near || busy || paused || !enabled() || !ready() || document.querySelector('dialog[open]')) return;
        busy = true;
        try { await load(); } catch { paused = true; } finally { busy = false; }
    };
    const observer = new IntersectionObserver(entries => {
        near = entries.some(entry => entry.isIntersecting);
        if (near) void check();
    }, { rootMargin: '0px 0px 180px 0px' });
    observer.observe(target);
    return { check() { void check(); }, resume() { paused = false; void check(); }, pause() { paused = true; }, dispose() { observer.disconnect(); } };
}
