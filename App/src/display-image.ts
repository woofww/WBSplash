export function displayImage(source: string, preview: boolean, saveData: boolean, physicalWidth = 1280): string {
    if (!preview && !saveData) return source;
    try {
        const url = new URL(source);
        if (url.protocol !== 'https:' || url.hostname !== 'images.unsplash.com') return source;
        url.searchParams.set('auto', 'format');
        const width = Number.isFinite(physicalWidth) && physicalWidth > 0 ? physicalWidth : 1280;
        const size = [960,1280,1600,1920,2560,3200,3840].find(size => size >= width) ?? 3840;
        url.searchParams.set('w', preview ? String(size) : '480');
        url.searchParams.set('q', preview ? '80' : '60');
        url.searchParams.set('dpr', '1');
        if (preview) url.searchParams.delete('h');
        return url.href;
    } catch { return source; }
}
