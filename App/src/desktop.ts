import { convertFileSrc, isTauri } from '@tauri-apps/api/core';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

// Keep the view independent from native transport. No arbitrary path operations are exposed.
if (isTauri()) {
    const call = (operation: string) => async (...args: unknown[]) => {
        const result = await invoke<any>('desktop', { operation, args });
        const photo = (p: any) => ({ ...p, thumb: p.local ? convertFileSrc(p.thumb) : p.thumb });
        if (['import-local','favorites'].includes(operation)) return result.map((p:any)=>p.missing?p:photo(p));
        if (['local-library', 'open-directory', 'tray-panel-data'].includes(operation) && result) return { ...result, photos: result.photos.map(photo) };
        if (operation === 'local-preview') return convertFileSrc(result);
        return result;
    };
    const methods = {
        connection: call('connection'), setKey: call('set-key'), clearKey: call('clear-key'),
        list: call('list'), importLocal: call('import-local'), openDirectory: call('open-directory'),
        localLibrary: call('local-library'), localPreview: call('local-preview'), save: call('save'), wallpaper: call('wallpaper'), openSavedFolder: call('open-saved-folder'),
        cacheStats: call('cache-stats'), clearCache: call('clear-cache'), openLink: call('open-link'),
        theme: call('theme'), setAppearance: call('set-appearance'), topics: call('topics'), groupPhotos: call('group-photos'),
        collections: call('collections'), importCollection: call('import-collection'),
        collectionCover: call('collection-cover'),
        photoInfo: call('photo-info'),
        favoriteIds:call('favorite-ids'), favorites:call('favorites'),setFavorite:call('set-favorite'),relocateFavorite:call('relocate-favorite'),
        windowControl: call('window-control'),
        trayPanelData: call('tray-panel-data'), traySetWallpaper: call('tray-set-wallpaper'), trayRandom: call('tray-random'),
        trayRotateConfig: call('tray-rotate-config'), trayOpenMain: call('tray-open-main'), trayOpenSettings: call('tray-open-settings'),
        trayHidePanel: call('tray-hide-panel'), trayQuit: call('tray-quit'),
        onWallpaperChanged(callback: () => void) {
            const pending = listen('wallpaper-changed', () => callback());
            return () => { void pending.then(fn => fn()); };
        },
        updateVersion: call('update-version'), checkUpdate: call('check-update'), installUpdate: call('install-update'),
        onUpdateProgress(callback: (progress: unknown) => void) {
            const pending = listen('updater-progress', event => callback(event.payload));
            return () => { void pending.then(fn => fn()); };
        },
        onTheme(callback: (theme: unknown) => void) {
            let disposed = false;
            const pending = listen('theme-changed', event => callback(event.payload));
            const update = () => { void methods.theme().then(callback).catch(console.error); };
            const media = matchMedia('(prefers-color-scheme: dark)');
            const accessibility = [matchMedia('(forced-colors: active)'), matchMedia('(prefers-contrast: more)'), matchMedia('(prefers-reduced-transparency: reduce)')];
            for (const query of [media, ...accessibility]) query.addEventListener('change', update);
            window.addEventListener('focus', update);
            void pending.then(unlisten => { if (disposed) unlisten(); });
            return () => { disposed = true; void pending.then(fn => fn()); for (const query of [media, ...accessibility]) query.removeEventListener('change', update); window.removeEventListener('focus', update); };
        },
        onCommand(callback: (command: string) => void) {
            const pending = listen<string>('app-command', event => callback(event.payload));
            return () => { void pending.then(fn => fn()); };
        }
    };
    window.desktop = methods as unknown as Window['desktop'];
}
