// Keep decoded images alive when only toolbar state or unchanged results are repainted.
const markup = new WeakMap<HTMLElement, string>();
export function renderGallery(root: HTMLElement, cards: { key: string; html: string }[]) {
    const previous = new Map(Array.from(root.children, node => [(node as HTMLElement).dataset.key!, node as HTMLElement]));
    let cursor = root.firstElementChild;
    for (const card of cards) {
        let node = previous.get(card.key);
        previous.delete(card.key);
        if (!node || markup.get(node) !== card.html) {
            const template = document.createElement('template');
            template.innerHTML = card.html;
            const replacement = template.content.firstElementChild as HTMLElement;
            replacement.dataset.key = card.key;
            markup.set(replacement, card.html);
            if (node) {
                if (cursor === node) cursor = replacement;
                node.replaceWith(replacement);
            }
            node = replacement;
        }
        if (node !== cursor) root.insertBefore(node, cursor);
        cursor = node.nextElementSibling;
    }
    for (const node of previous.values()) node.remove();
}
