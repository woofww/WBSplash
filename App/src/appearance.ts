export type MotionPreference = 'system' | 'full' | 'compact';
export type AppearancePreferences = { mode: 'system' | 'light' | 'dark'; glass: boolean; highContrast: boolean; motion: MotionPreference };
export type SystemTheme = {
    platform?: 'windows' | 'macos'; dark: boolean; accent: string; onAccent: string; reducedMotion: boolean;
    material?: 'acrylic' | 'liquid-glass' | 'vibrancy' | 'solid'; materialReason?: string;
    contrast?: boolean; preferences?: AppearancePreferences; revision?: number;
};

export function materialStatus(theme: SystemTheme): string {
    if (theme.material && theme.material !== 'solid') return '窗口毛玻璃已启用，照片保持清晰。';
    switch (theme.materialReason) {
        case 'disabled': return '毛玻璃已关闭，使用实色背景。';
        case 'contrast': return '深色高对比度使用实色背景，保证文字清晰。';
        case 'system-contrast': return '系统对比度主题已启用，使用实色背景。';
        case 'system-transparency': return '系统未开启透明效果，当前使用实色背景。';
        default: return '当前使用实色背景；系统或辅助功能可能限制透明效果。';
    }
}

export function mountAppearance(api: {setAppearance(value: AppearancePreferences): Promise<SystemTheme>}) {
    const preferences = document.getElementById('preferences')!;
    preferences.querySelector('.sheet-heading')!.insertAdjacentHTML('afterend', `<section class="appearance-settings" aria-labelledby="appearance-title"><h3 id="appearance-title">外观</h3><fieldset class="theme-options"><legend>主题</legend>${[['system','跟随系统'],['light','浅色'],['dark','深色']].map(([value,label])=>`<label class="theme-option"><input type="radio" name="appearance-mode" value="${value}"><span>${label}</span></label>`).join('')}</fieldset><div class="browse-setting"><div><label for="appearance-glass">窗口毛玻璃</label><p id="glass-hint" class="hint">使用系统原生材质，照片保持清晰。</p></div><input id="appearance-glass" type="checkbox" role="switch" aria-describedby="glass-hint"></div><div class="browse-setting"><div><label for="appearance-contrast">深色高对比度</label><p class="hint" id="contrast-hint">深色时使用黑底、亮文字和清晰边界，并暂停毛玻璃。</p></div><input id="appearance-contrast" type="checkbox" role="switch" aria-describedby="contrast-hint"></div><fieldset class="theme-options"><legend>动效</legend>${[['system','跟随系统'],['full','完整'],['compact','精简']].map(([value,label])=>`<label class="theme-option"><input type="radio" name="appearance-motion" value="${value}"><span>${label}</span></label>`).join('')}</fieldset><p class="hint" id="motion-hint">完整包含入场与重排动画；精简只保留淡入淡出，低性能电脑更流畅。帧率不足时完整模式也会自动降级。</p><p id="appearance-status" class="hint" role="status" aria-live="polite"></p></section>`);
    const modes = [...document.querySelectorAll<HTMLInputElement>('input[name=appearance-mode]')];
    const motions = [...document.querySelectorAll<HTMLInputElement>('input[name=appearance-motion]')];
    const glass = document.getElementById('appearance-glass') as HTMLInputElement;
    const contrast = document.getElementById('appearance-contrast') as HTMLInputElement;
    const status = document.getElementById('appearance-status')!;
    const controls = [...modes, ...motions, glass, contrast];
    let revision = -1;
    let last: SystemTheme | undefined;
    let saving = false;
    let transitionTimer: ReturnType<typeof setTimeout> | undefined;
    const apply = (theme: SystemTheme) => {
        if ((theme.revision ?? 0) < revision) return;
        const root = document.documentElement;
        const reduced = theme.reducedMotion || theme.contrast || document.hidden || (typeof matchMedia === 'function' && (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(forced-colors: active)').matches || matchMedia('(prefers-contrast: more)').matches));
        if (reduced || !last || last.dark !== theme.dark) {
            clearTimeout(transitionTimer);
            if (last && last.dark !== theme.dark && !last.contrast && !last.reducedMotion && !reduced) {
                root.dataset.themeTransition = 'true';
                transitionTimer = setTimeout(() => { delete root.dataset.themeTransition; },250);
            } else delete root.dataset.themeTransition;
        }
        revision = theme.revision ?? 0;
        last = theme;
        if (theme.platform) root.dataset.platform = theme.platform;
        root.dataset.material = theme.material || 'solid';
        root.dataset.theme = theme.dark ? 'dark' : 'light';
        root.dataset.contrast = theme.contrast ? 'high' : 'normal';
        const motionPref = theme.preferences?.motion ?? 'system';
        root.dataset.motionPreference = motionPref;
        root.dataset.motion = motionPref === 'system' && theme.reducedMotion ? 'reduced' : 'normal';
        root.style.setProperty('--accent', theme.accent);
        root.style.setProperty('--on-accent', theme.onAccent);
        root.style.colorScheme = theme.dark ? 'dark' : 'light';
        const value = theme.preferences ?? {mode:'system',glass:true,highContrast:false,motion:'system' as MotionPreference};
        for (const radio of modes) radio.checked = radio.value === value.mode;
        for (const radio of motions) radio.checked = radio.value === (value.motion ?? 'system');
        glass.checked = value.glass;
        contrast.checked = value.highContrast;
        document.getElementById('glass-hint')!.textContent = materialStatus(theme);
        status.textContent = '';
    };
    const save = async () => {
        if (saving || !last) return;
        const value: AppearancePreferences = {mode:modes.find(input=>input.checked)!.value as AppearancePreferences['mode'],glass:glass.checked,highContrast:contrast.checked,motion:(motions.find(input=>input.checked)?.value ?? 'system') as MotionPreference};
        saving = true;
        for (const input of controls) input.disabled = true;
        status.textContent = '正在应用外观…';
        try { apply(await api.setAppearance(value)); }
        catch { apply(last); status.textContent = '外观设置未能应用，请重试。'; }
        finally { saving = false; for (const input of controls) input.disabled = false; }
    };
    for (const input of controls) { input.disabled = true; input.onchange = () => { void save(); }; }
    return (theme: SystemTheme) => { apply(theme); if (!saving) for (const input of controls) input.disabled = false; };
}
