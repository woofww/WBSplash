// Fill the visible window in serial pages; a failure pauses until a deliberate action.
export function mountScrollLoading(target: HTMLElement, enabled: () => boolean, ready: () => boolean, load: () => Promise<boolean | void>) {
    let busy = false, paused = false, disposed = false;
    const near = () => { const rect = target.getBoundingClientRect(); return target.getClientRects().length > 0 && rect.top <= window.innerHeight + 180 && rect.bottom >= 0; };
    const check = async () => {
        if (busy || disposed) return;
        busy = true;
        try {
            while (!disposed && !paused && enabled() && ready() && !document.querySelector('dialog[open]') && near()) {
                const before = target.getBoundingClientRect().top;
                const progressed = await load();
                if (progressed === false || (progressed !== true && target.getBoundingClientRect().top <= before + 1)) break;
            }
        } catch { paused = true; } finally { busy = false; }
    };
    const observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) void check();
    }, { rootMargin: '0px 0px 180px 0px' });
    observer.observe(target);
    const resize = () => { void check(); };
    window.addEventListener('resize', resize);
    return { check() { void check(); }, resume() { paused = false; void check(); }, pause() { paused = true; }, dispose() { if (disposed) return; disposed = true; observer.disconnect(); window.removeEventListener('resize', resize); } };
}
