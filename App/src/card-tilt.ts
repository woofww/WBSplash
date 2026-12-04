import { motionLevel } from './ui-motion';

// Pointer-reactive 3D tilt + glare for photo cards. Transform/opacity only,
// one rAF loop while the pointer is over a card, lerped toward the target
// so motion feels springy without a physics engine. Full motion tier only;
// compact/reduced-motion users keep the plain hover zoom.
const MAX_TILT = 6; // degrees
const LERP = 0.16;

export function mountCardTilt(root: HTMLElement) {
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    let card: HTMLElement | null = null;
    let raf = 0;
    let targetX = 0, targetY = 0, currentX = 0, currentY = 0;

    const enabled = () => fine.matches && motionLevel() === 'full' && document.documentElement.dataset.motionDegraded !== 'true';

    function paint() {
        raf = 0;
        if (!card) return;
        currentX += (targetX - currentX) * LERP;
        currentY += (targetY - currentY) * LERP;
        card.style.transform = `perspective(720px) rotateX(${currentX.toFixed(2)}deg) rotateY(${currentY.toFixed(2)}deg) scale(1.03)`;
        if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) raf = requestAnimationFrame(paint);
    }
    function schedule() { if (!raf) raf = requestAnimationFrame(paint); }

    function release() {
        if (!card) return;
        const node = card;
        card = null;
        cancelAnimationFrame(raf); raf = 0;
        node.classList.remove('tilting');
        const from = node.style.transform;
        node.style.transform = '';
        if (from && from !== 'none') {
            node.animate([{ transform: from }, { transform: 'perspective(720px) rotateX(0deg) rotateY(0deg) scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,1.35,.3,1)' });
        }
    }

    root.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' || event.buttons || !enabled()) return;
        const next = (event.target as HTMLElement).closest<HTMLElement>('.photo');
        if (!next) { release(); return; }
        if (next !== card) { release(); card = next; currentX = 0; currentY = 0; card.classList.add('tilting'); }
        const rect = card.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        targetY = (px - 0.5) * MAX_TILT * 2;
        targetX = (0.5 - py) * MAX_TILT * 2;
        card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
        schedule();
    });
    root.addEventListener('pointerleave', release);
    root.addEventListener('pointerdown', release);
    window.addEventListener('scroll', release, { capture: true, passive: true });
    window.addEventListener('blur', release);
    fine.addEventListener('change', release);
    return release;
}
