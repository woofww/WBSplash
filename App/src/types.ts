import type { SearchFilters } from './discovery';
import type { SystemTheme,AppearancePreferences } from './appearance';
import type { PhotoInfo } from './photo-info';

export type Photo = {
    id: string;
    title: string;
    author: string;
    authorUrl?: string;
    sourceUrl?: string;
    thumb: string;
    preview: string;
    width: number;
    height: number;
    color: string;
    local: boolean;
    missing?:boolean;
};
export type Group = {
    kind: 'topic' | 'collection';
    id: string;
    title: string;
};
export type Topic = {
    id: string;
    title: string;
    count: number;
    cover?: string;
};
export type Connection = {
    configured: boolean;
    canStore: boolean;
};
declare global {
    interface Window {
        desktop: {
            connection(): Promise<Connection>;
            favoriteIds():Promise<string[]>;
            favorites():Promise<Photo[]>;
            setFavorite(photo:Photo,enabled:boolean):Promise<string[]>;
            relocateFavorite(id:string):Promise<boolean>;
            photoInfo(id: string): Promise<PhotoInfo>;
            setKey(key: string): Promise<boolean>;
            clearKey(): Promise<boolean>;
            list(query: string, page: number, refresh: boolean, filters?:SearchFilters): Promise<{
                photos: Photo[];
                hasMore: boolean;
                cached: boolean;
            }>;
            importLocal(): Promise<Photo[]>;
            openDirectory(): Promise<{
                name: string;
                photos: Photo[];
                truncated: boolean;
            } | null>;
            localLibrary(): Promise<{
                photos: Photo[];
                directories: string[];
                missing: number;
            }>;
            localPreview(id: string): Promise<string>;
            openSavedFolder(): Promise<void>;
            wallpaper(id: string): Promise<void>;
            trayPanelData(): Promise<{ photos: Photo[]; rotate: { enabled: boolean; intervalHours: number; lastId: string } }>;
            traySetWallpaper(id: string): Promise<void>;
            trayRandom(): Promise<{ id: string; title: string }>;
            trayRotateConfig(enabled: boolean, intervalHours: number): Promise<{ enabled: boolean; intervalHours: number; lastId: string }>;
            trayOpenMain(): Promise<void>;
            trayOpenSettings(): Promise<void>;
            trayHidePanel(): Promise<void>;
            trayQuit(): Promise<void>;
            onWallpaperChanged(callback: () => void): () => void;
            windowControl(action: 'minimize' | 'maximize' | 'close' | 'drag'): Promise<boolean>;
            updateVersion(): Promise<string>;
            checkUpdate(): Promise<{ available: boolean; version: string; notes?: string }>;
            installUpdate(): Promise<void>;
            onUpdateProgress(callback: (progress: {received?: number; total?: number; stage?: string}) => void): () => void;
            save(id: string, saveAs?: boolean): Promise<{
                canceled: boolean;
                bytes?: number;
                folder?: boolean;
            }>;
            theme(): Promise<SystemTheme>;
            setAppearance(value: AppearancePreferences): Promise<SystemTheme>;
            onTheme(callback: (theme: SystemTheme) => void): () => void; onCommand(callback: (command: string) => void): () => void;
            topics(page: number): Promise<Topic[]>;
            groupPhotos(kind: string, id: string, page: number): Promise<{
                photos: Photo[];
                hasMore: boolean;
                cached: boolean;
            }>;
            collections(): Promise<Topic[]>;
            importCollection(value: string): Promise<Topic>;
            collectionCover(id:string): Promise<string>;
            cacheStats(): Promise<{
                images: number;
                metadata: number;
            }>;
            clearCache(): Promise<{
                freed: number;
                remaining: number;
                failed: number;
            }>;
            openLink(url: string): Promise<void>;
        };
    }
}
