import { animate, motionLevel, spring, watchMotionPreference } from './ui-motion';

// Grid motion trio with a low-end performance budget (Intel iGPU + WKWebView
// is the acceptance device): wave entrance for new cards, FLIP reflow for
// retained cards, and adaptive degradation when frames run long.
//
// Budgets:
// - Entrance: stagger 35ms, delay capped at 175ms, at most 24 cards per batch.
// - FLIP: only cards in/near the viewport, at most 30; rect reads are batched
//   before any animation writes (no layout thrash).
// - Adaptive: while grid animations run, rAF frame times are sampled. If the
//   average frame exceeds 20ms (<50fps sustained), the session latches into
//   degraded mode: entrances become fade-only with no stagger and FLIP is
//   capped to 8 cards. The latch never flips back within a session.
// - The 精简 (compact) motion setting skips FLIP entirely and fades entrances.
// Only transform/opacity are animated; will-change is set during playback and
// always cleared afterwards.

const MAX_BATCH = 24;
const MAX_FLIP = 30;
const MAX_FLIP_DEGRADED = 8;
const STAGGER_MS = 35;
const MAX_DELAY_MS = 175; // delay + spring stays within ~450ms
const FRAME_BUDGET_MS = 20;
const SAMPLE_TARGET = 36;

const entered = new Set<string>();
const pending = new Map<string, HTMLElement>();
const running = new Map<HTMLElement, ReturnType<typeof animate>>();
let observer: IntersectionObserver | null = null;
let degraded = false;

// --- frame sampler -------------------------------------------------------
let sampling = false;
let samples: number[] = [];
let lastFrame = 0;
function startSampler() {
    if (sampling || degraded) return;
    sampling = true;
    samples = [];
    lastFrame = performance.now();
    const tick = (now: number) => {
        const delta = now - lastFrame;
        lastFrame = now;
        if (running.size > 0 && delta > 0 && delta < 250) samples.push(delta);
        if (samples.length >= SAMPLE_TARGET) {
            const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
            sampling = false;
            if (avg > FRAME_BUDGET_MS) {
                degraded = true;
                document.documentElement.dataset.motionDegraded = 'true';
                console.info(`[wbsplash] grid motion degraded: avg frame ${avg.toFixed(1)}ms > ${FRAME_BUDGET_MS}ms`);
                cancelGridMotion();
            }
            return;
        }
        if (running.size > 0 || samples.length > 0) requestAnimationFrame(tick);
        else sampling = false;
    };
    requestAnimationFrame(tick);
}

// --- helpers -------------------------------------------------------------
function clearNode(node: HTMLElement) {
    running.get(node)?.cancel();
    running.delete(node);
    node.style.removeProperty('transform');
    node.style.removeProperty('opacity');
    node.style.removeProperty('will-change');
}

export function cancelGridMotion() {
    for (const node of [...running.keys()]) clearNode(node);
    for (const node of pending.values()) {
        node.style.removeProperty('transform');
        node.style.removeProperty('opacity');
        node.style.removeProperty('will-change');
    }
    pending.clear();
}
watchMotionPreference(cancelGridMotion);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelGridMotion(); });

function play(node: HTMLElement, keyframes: Record<string, unknown>, options: Record<string, unknown>) {
    clearNode(node);
    node.style.willChange = 'transform, opacity';
    const control = animate(node, keyframes as never, options as never);
    running.set(node, control);
    startSampler();
    void control.then(() => { if (running.get(node) === control) { running.delete(node); clearNode(node); } }).catch(() => clearNode(node));
}

const fadeOnly = () => degraded || motionLevel() === 'compact';

function runEntrance(batch: HTMLElement[]) {
    const level = motionLevel();
    batch.forEach((node, i) => {
        const key = node.dataset.key!;
        if (pending.get(key) === node) pending.delete(key);
        observer?.unobserve(node);
        if (entered.has(key) || i >= MAX_BATCH || level === 'off') {
            entered.add(key);
            clearNode(node);
            return;
        }
        entered.add(key);
        if (fadeOnly()) {
            play(node, { opacity: [0, 1] }, { duration: .16, ease: 'easeOut' });
        } else {
            play(node, { transform: ['translateY(12px)', 'translateY(0px)'], opacity: [0, 1] },
                { type: spring, duration: .42, bounce: .18, delay: Math.min(i * STAGGER_MS, MAX_DELAY_MS) / 1000 });
        }
    });
}

function ensureObserver() {
    if (observer) return;
    observer = new IntersectionObserver(entries => {
        const batch = entries.filter(e => e.isIntersecting).map(e => e.target as HTMLElement);
        if (!batch.length) return;
        // Keep the IO callback light: do the style work on the next frame.
        requestAnimationFrame(() => runEntrance(batch.slice(0, MAX_BATCH * 2)));
    }, { rootMargin: '0px 0px 40px 0px' });
}

function registerEntrance(node: HTMLElement) {
    const key = node.dataset.key!;
    const stale = pending.get(key);
    if (stale && stale !== node) { observer?.unobserve(stale); pending.delete(key); }
    if (motionLevel() === 'off') { entered.add(key); clearNode(node); return; }
    ensureObserver();
    node.style.opacity = '0';
    if (!fadeOnly()) node.style.transform = 'translateY(12px)';
    pending.set(key, node);
    observer!.observe(node);
}

// Keyboard focus must never land on a still-hidden card.
export function forceEnter(node: HTMLElement | null) {
    const article = node?.closest<HTMLElement>('article[data-key]');
    if (article && pending.get(article.dataset.key!) === article) runEntrance([article]);
}

// Last known layout rects (document coordinates, so scroll changes between
// paints do not skew deltas). Async view restores paint an empty grid first;
// the cache lets retained cards still FLIP from where they were a moment ago.
let lastRects: { map: Map<string, { left: number; top: number }>; time: number } | null = null;
const LAST_RECTS_TTL_MS = 1500;

function docRect(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    return { left: r.left + scrollX, top: r.top + scrollY, bottom: r.bottom, topV: r.top, right: r.right, leftV: r.left };
}

// Capture visual rects before the repaint; call the returned function after it.
export function beginGridFlip(root: HTMLElement) {
    const hadChildren = root.children.length > 0;
    const level = motionLevel();
    let old = new Map<string, { left: number; top: number }>();
    if (level === 'full' && hadChildren) {
        // Batched reads first: no writes between rect reads.
        for (const child of root.children) {
            const el = child as HTMLElement;
            if (!el.dataset.key) continue;
            const r = docRect(el);
            old.set(el.dataset.key, { left: r.left, top: r.top });
        }
    } else if (level === 'full' && lastRects && performance.now() - lastRects.time < LAST_RECTS_TTL_MS) {
        old = lastRects.map;
    }
    const flipAllowed = level === 'full' && old.size > 0;
    // Stop in-flight motion after capturing so layout reads below are clean.
    for (const node of [...running.keys()]) clearNode(node);
    return (append = false) => {
        const flipContext = flipAllowed && !append;
        const children = [...root.children] as HTMLElement[];
        // Phase 1: batched reads — decide every target before animating any.
        const vh = innerHeight, vw = innerWidth;
        const flips: { node: HTMLElement; dx: number; dy: number }[] = [];
        const fresh: HTMLElement[] = [];
        const layout = new Map<string, { left: number; top: number }>();
        for (const node of children) {
            const key = node.dataset.key!;
            if (!key) continue;
            const r = docRect(node);
            layout.set(key, { left: r.left, top: r.top });
            const prev = old.get(key);
            if (prev && flipContext) {
                entered.add(key);
                if (pending.get(key) === node) { pending.delete(key); observer?.unobserve(node); }
                const nearViewport = r.bottom > -80 && r.topV < vh + 80 && r.right > -80 && r.leftV < vw + 80;
                const dx = prev.left - r.left, dy = prev.top - r.top;
                if (nearViewport && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) flips.push({ node, dx, dy });
                else clearNode(node);
            } else if (!entered.has(key)) {
                fresh.push(node);
            }
        }
        if (layout.size) lastRects = { map: layout, time: performance.now() };
        // Phase 2: writes.
        const cap = degraded ? MAX_FLIP_DEGRADED : MAX_FLIP;
        flips.slice(0, cap).forEach(({ node, dx, dy }) => {
            play(node, { transform: [`translate(${dx}px, ${dy}px)`, 'translate(0px, 0px)'] },
                { type: spring, duration: degraded ? .22 : .34, bounce: .12 });
        });
        for (const f of flips.slice(cap)) clearNode(f.node);
        for (const node of fresh) {
            if (flipContext) {
                entered.add(node.dataset.key!);
                if (fadeOnly()) play(node, { opacity: [0, 1] }, { duration: .16, ease: 'easeOut' });
                else play(node, { transform: ['scale(.97)', 'scale(1)'], opacity: [0, 1] },
                    { type: spring, duration: .3, bounce: .15 });
            } else {
                registerEntrance(node);
            }
        }
    };
}
