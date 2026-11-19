export function displayImage(source: string, preview: boolean, saveData: boolean): string {
    if (!saveData) return source;
    try {
        const url = new URL(source);
        if (url.protocol !== 'https:' || url.hostname !== 'images.unsplash.com') return source;
        url.searchParams.set('auto', 'format');
        url.searchParams.set('w', preview ? '1280' : '480');
        url.searchParams.set('q', preview ? '75' : '60');
        url.searchParams.set('dpr', '1');
        return url.href;
    } catch { return source; }
}
