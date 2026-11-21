// Bound network work independently of the browser's native lazy-loading distance.
export function mountLazyImages(root: HTMLElement) {
    const queue: HTMLImageElement[] = [];
    const active = new Map<HTMLImageElement, number>();
    const timers = new Map<HTMLImageElement, ReturnType<typeof setTimeout>>();
    const observed = new Set<HTMLImageElement>();
    let disposed = false;
    let attempt = 0;
    function pump() {
        while (!disposed && active.size < 3 && queue.length) {
            const image = queue.shift()!;
            if (root.contains?.(image) === false) continue;
            const token = ++attempt;
            active.set(image, token);
            const finish = (failed: boolean) => {
                if (disposed || active.get(image) !== token) return;
                active.delete(image);
                clearTimeout(timers.get(image));
                timers.delete(image);
                image.onload = image.onerror = null;
                if (failed) {
                    image.removeAttribute('src');
                    image.classList.add('image-failed');
                    image.alt = '';
                }
                image.dataset.imageState = failed ? 'failed' : 'loaded';
                if (!failed) image.alt = image.dataset.alt || '';
                image.parentElement?.setAttribute('aria-label', `${failed ? '重新加载' : '预览'} ${image.dataset.alt || '照片'}`);
                observer.unobserve?.(image); observed.delete(image);
                pump();
            };
            image.dataset.imageState = 'loading';
            image.onload = () => {
                // Reveal decoded pixels, rather than fading in while decoding is still pending.
                if (typeof image.decode === 'function') void image.decode().then(() => finish(false), () => finish(true));
                else finish(false);
            };
            image.onerror = () => finish(true);
            timers.set(image, setTimeout(() => finish(true), 25000));
            image.src = image.dataset.src!;
        }
    }
    const observer = new IntersectionObserver(entries => {
        if (disposed) return;
        for (const entry of entries) {
            const image = entry.target as HTMLImageElement;
            if (root.contains?.(image) === false) continue;
            if (!entry.isIntersecting) {
                const index = queue.indexOf(image);
                if (index >= 0) queue.splice(index, 1);
                continue;
            }
            if (image.dataset.imageState !== 'pending' || queue.includes(image)) continue;
            queue.push(image);
        }
        pump();
    }, { rootMargin: '160px 0px' });
    function observe() {
        for (const image of observed) {
            if (root.contains?.(image) !== false) continue;
            observer.unobserve?.(image); observed.delete(image);
            const index = queue.indexOf(image);
            if (index >= 0) queue.splice(index, 1);
            if (active.delete(image)) {
                clearTimeout(timers.get(image)); timers.delete(image);
                image.onload = image.onerror = null; image.removeAttribute('src');
            }
        }
        for (const image of root.querySelectorAll<HTMLImageElement>('img[data-src]')) {
            if (image.dataset.imageState) continue;
            image.dataset.imageState = 'pending';
            observed.add(image);
            observer.observe(image);
        }
        pump();
    }
    observe();
    return Object.assign(() => {
        disposed = true;
        observer.disconnect();
        observed.clear();
        queue.length = 0;
        for (const image of active.keys()) {
            clearTimeout(timers.get(image));
            image.onload = image.onerror = null;
            image.removeAttribute('src');
        }
        active.clear();
        timers.clear();
    }, { observe, retry(image: HTMLImageElement) {
        if (disposed || !root.contains(image) || image.dataset.imageState !== 'failed') return false;
        image.dataset.imageState = 'pending'; image.alt = '';
        observed.add(image);
        image.classList.remove('image-failed');
        queue.push(image); pump();
        return true;
    } });
}
