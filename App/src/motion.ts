export type ImageFrame = { left: number; top: number; width: number; height: number };
export function imageTransform(from: ImageFrame, to: ImageFrame): string {
    if (to.width <= 0 || to.height <= 0) return 'none';
    return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}
