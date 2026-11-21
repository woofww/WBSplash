export function mountHoverPreview(root: HTMLElement) {
    if (typeof HTMLElement === 'undefined' || !('showPopover' in HTMLElement.prototype) || typeof CSS === 'undefined' || !CSS.supports('selector(:popover-open)')) return () => {};
    const surface = document.createElement('div');
    surface.id = 'hover-preview';
    surface.setAttribute('popover', 'manual');
    surface.setAttribute('aria-hidden', 'true');
    const enlarged = document.createElement('img');
    enlarged.alt = '';
    surface.append(enlarged);
    document.body.append(surface);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let target: HTMLElement | null = null;
    const pointer = matchMedia('(hover: hover) and (pointer: fine)');
    function close() {
        clearTimeout(timer); timer = undefined; target = null;
        if (surface.matches(':popover-open')) surface.hidePopover();
    }
    root.addEventListener('pointerover', event => {
        if (event.pointerType !== 'mouse' || event.buttons || !pointer.matches) return;
        const card = (event.target as HTMLElement).closest<HTMLElement>('.photo');
        if (!card || card === target) return;
        close(); target = card;
        timer = setTimeout(() => {
            timer = undefined;
            const image = card.querySelector('img');
            if (target !== card || !card.isConnected || document.hidden || !document.hasFocus() || document.querySelector('dialog[open]') || image?.dataset.imageState !== 'loaded') return;
            const rect = card.getBoundingClientRect();
            const width = Math.min(520, rect.width * 1.55, innerWidth - 32);
            const height = Math.min(width / (image.naturalWidth / image.naturalHeight || 1.6), innerHeight - 100);
            Object.assign(surface.style, {width:width+'px', height:height+'px', left:Math.max(16,Math.min(rect.left+(rect.width-width)/2,innerWidth-width-16))+'px', top:Math.max(16,Math.min(rect.top+(rect.height-height)/2,innerHeight-height-16))+'px'});
            enlarged.src = image.currentSrc || image.src;
            surface.showPopover();
        }, 1000);
    });
    root.addEventListener('pointerout', event => {
        if (target && !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) close();
    });
    root.addEventListener('pointerdown', close);
    window.addEventListener('scroll', close, {capture:true, passive:true});
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    document.addEventListener('visibilitychange', close);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    document.addEventListener('beforetoggle', event => { if (event.target instanceof HTMLDialogElement) close(); }, true);
    pointer.addEventListener('change', close);
    return close;
}
