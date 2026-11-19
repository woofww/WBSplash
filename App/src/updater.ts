import { mountWhatsNew } from './whats-new';

type UpdateInfo = { available: boolean; version: string; notes?: string };
type Progress = { received?: number; total?: number; stage?: string };
type UpdateAPI = {
    updateVersion(): Promise<string>; checkUpdate(): Promise<UpdateInfo>; installUpdate(): Promise<void>;
    onUpdateProgress(callback: (progress: Progress) => void): () => void;
};

export function mountUpdater(api: UpdateAPI) {
    const preferences = document.getElementById('preferences')!;
    preferences.insertAdjacentHTML('beforeend', `<div class="browse-setting update-setting"><div><strong>应用更新 <span id="app-version"></span></strong><p class="hint">启动时自动检查。更新包经过签名校验，无需账号或更新密钥。</p></div><input id="auto-update" type="checkbox" role="switch" aria-label="启动时检查更新"></div><div class="row"><button id="check-update" class="quiet">检查更新</button><button id="show-update" class="quiet hidden">查看新版本</button></div><p id="update-status" role="status" aria-live="polite"></p>`);
    document.getElementById('app')!.insertAdjacentHTML('beforeend', `<dialog id="update-dialog" class="sheet" aria-labelledby="update-title"><div class="sheet-heading"><h2 id="update-title">发现新版本</h2><button id="close-update" class="icon" aria-label="关闭更新">×</button></div><p>安装完成后应用将重新启动。</p><p id="update-notes" class="update-notes"></p><progress id="update-progress" class="hidden" aria-label="更新下载进度"></progress><p id="update-detail" role="status" aria-live="polite"></p><div class="row"><button id="install-update" class="primary">下载并安装</button><button id="later-update" class="quiet">稍后</button></div></dialog>`);
    const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
    const auto = get<HTMLInputElement>('auto-update'), check = get<HTMLButtonElement>('check-update');
    const show = get<HTMLButtonElement>('show-update'), install = get<HTMLButtonElement>('install-update');
    const dialog = get<HTMLDialogElement>('update-dialog'), progress = get<HTMLProgressElement>('update-progress');
    let info: UpdateInfo | undefined, checking = false, installing = false;
    auto.checked = true;
    try { auto.checked = localStorage.getItem('wbsplash.autoUpdate') !== 'false'; } catch {}
    auto.onchange = () => { try { localStorage.setItem('wbsplash.autoUpdate', String(auto.checked)); } catch {} };
    void api.updateVersion().then(version => { get('app-version').textContent = `v${version}`; mountWhatsNew(version); }).catch(() => {});
    const open = () => {
        if (!info?.available || dialog.open) return;
        get('update-title').textContent = `新版本 ${info.version}`;
        get('update-notes').textContent = info.notes || '此版本包含体验改进与问题修复。';
        get('update-detail').textContent = '';
        progress.classList.add('hidden');
        dialog.showModal();
    };
    const checkNow = async (manual: boolean) => {
        if (checking || installing) return;
        checking = true; check.disabled = true;
        get('update-status').textContent = '正在检查更新…';
        try {
            info = await api.checkUpdate();
            show.classList.toggle('hidden', !info.available);
            document.getElementById('settings')!.classList.toggle('has-update', info.available);
            get('update-status').textContent = info.available ? `新版本 ${info.version} 已可用` : `当前已是最新版本（${info.version}）`;
            if (manual && info.available) open();
        } catch (error) { get('update-status').textContent = String(error instanceof Error ? error.message : error); }
        finally { checking = false; check.disabled = false; }
    };
    check.onclick = () => void checkNow(true);
    show.onclick = open;
    const close = () => { if (!installing) dialog.close(); };
    get('close-update').onclick = close; get('later-update').onclick = close;
    dialog.oncancel = event => { if (installing) event.preventDefault(); };
    install.onclick = async () => {
        if (installing) return;
        installing = true; install.disabled = true; check.disabled = true;
        get<HTMLButtonElement>('later-update').disabled = true; get<HTMLButtonElement>('close-update').disabled = true;
        progress.removeAttribute('value'); progress.classList.remove('hidden');
        get('update-detail').textContent = '正在下载更新…';
        try { await api.installUpdate(); get('update-detail').textContent = '更新已完成，正在重新启动…'; }
        catch (error) { get('update-detail').textContent = String(error instanceof Error ? error.message : error); progress.classList.add('hidden'); }
        finally { installing = false; install.disabled = false; check.disabled = false; get<HTMLButtonElement>('later-update').disabled = false; get<HTMLButtonElement>('close-update').disabled = false; }
    };
    const unlisten = api.onUpdateProgress(data => {
        if (!installing) return;
        if (data.stage === 'verifying') { progress.removeAttribute('value'); get('update-detail').textContent = '正在校验签名并安装…'; }
        else if (data.total && data.received !== undefined) {
            progress.max = data.total; progress.value = data.received;
            get('update-detail').textContent = `正在下载更新… ${Math.min(100, Math.floor(data.received / data.total * 100))}%`;
        }
    });
    const timer = setTimeout(() => { if (auto.checked) void checkNow(false); }, 10000);
    return () => { clearTimeout(timer); unlisten(); };
}
