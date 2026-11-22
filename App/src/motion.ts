export type ImageFrame = { left: number; top: number; width: number; height: number };
export function previewFrame(viewWidth: number, controlsTop: number, ratio: number): ImageFrame {
    const margin = Math.min(72, Math.max(24, viewWidth * .035));
    const top = 52, height = Math.max(1, controlsTop - 20 - top);
    const aspect = Number.isFinite(ratio) && ratio > 0 ? ratio : 1.5;
    const width = Math.min(Math.max(1, viewWidth - margin * 2), height * aspect);
    return {width, height:width / aspect, left:(viewWidth - width) / 2, top:top + Math.max(0, height - width / aspect) / 2};
}
export function imageMorph(from: ImageFrame, to: ImageFrame): {transform: string; clipPath: string} {
    if (from.width <= 0 || from.height <= 0 || to.width <= 0 || to.height <= 0) return {transform:'none',clipPath:'inset(0% 0%)'};
    const scale = Math.max(from.width / to.width, from.height / to.height);
    const x = from.left + from.width / 2 - to.left - to.width * scale / 2;
    const y = from.top + from.height / 2 - to.top - to.height * scale / 2;
    const cropX = Math.max(0, (1 - from.width / (to.width * scale)) / 2) * 100;
    const cropY = Math.max(0, (1 - from.height / (to.height * scale)) / 2) * 100;
    return {transform:`translate(${x}px, ${y}px) scale(${scale})`,clipPath:`inset(${cropY}% ${cropX}%)`};
}
