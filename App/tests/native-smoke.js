// Included only in builds with the native-smoke Cargo feature; uses an isolated profile and Pictures folder.
(async () => {
    const checks = [];
    const wait = async (fn) => {
        for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise(resolve => setTimeout(resolve, 50)); }
        throw Error('Timed out waiting for the renderer');
    };
    const assert = (condition, message) => { if (!condition) throw Error(message); checks.push(message); };
    try {
        await wait(() => window.desktop && document.getElementById('local'));
        assert(!await window.desktop.connection().then(c => c.configured), 'isolated profile starts without a key');
        document.getElementById('local').click();
        await wait(() => document.querySelectorAll('#grid .photo').length === 1);
        const thumb = document.querySelector('#grid img');
        await wait(() => thumb.complete && thumb.naturalWidth > 0);
        assert(thumb.src.includes('asset.localhost') || thumb.src.startsWith('asset:'), 'thumbnail loads through the scoped asset protocol');
        document.querySelector('#grid .photo').click();
        await wait(() => document.getElementById('large').style.opacity === '1');
        assert(document.getElementById('large').naturalWidth === 1200, 'real WebView preview decodes the original aspect ratio');
        document.getElementById('save').click();
        await wait(() => document.getElementById('save-status').textContent.includes('已保存'));
        checks.push('renderer invokes native save successfully');
        document.getElementById('close-preview').click();
        await wait(() => !document.getElementById('preview').open);
        assert(document.activeElement.classList.contains('photo'), 'closing preview restores gallery focus');
        await window.desktop.setKey('native-smoke-fixture-key-1234');
        assert((await window.desktop.connection()).configured, 'system credential storage accepts a key');
        const before = await window.desktop.cacheStats();
        assert(before.images > 0, 'cache statistics report generated image bytes');
        const cleared = await window.desktop.clearCache();
        assert(cleared.freed > 0 && cleared.remaining === 0 && cleared.failed === 0, 'native cache cleanup removes generated files');
        assert((await window.desktop.connection()).configured, 'cache cleanup preserves the credential');
        await window.desktop.clearKey();
        assert(!(await window.desktop.connection()).configured, 'credential removal succeeds');
        const theme = await window.desktop.theme();
        assert(['windows', 'macos'].includes(theme.platform) && /^#[a-f0-9]{6}$/i.test(theme.accent), 'native theme bridge returns system theme data');
        await window.__TAURI_INTERNALS__.invoke('desktop', { operation: 'smoke-report', args: [{ passed: true, checks }] });
    } catch (error) {
        await window.__TAURI_INTERNALS__.invoke('desktop', { operation: 'smoke-report', args: [{ passed: false, checks, error: String(error) }] });
    }
})();
