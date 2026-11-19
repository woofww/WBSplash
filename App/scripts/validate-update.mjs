import assert from 'node:assert/strict';

export function prepareManifest(manifest, release, expectedVersion) {
    assert.equal(manifest.version.replace(/^v/, ''), expectedVersion, 'Manifest version mismatch');
    for (const prefix of ['windows-x86_64', 'darwin-aarch64']) {
        assert.ok(Object.keys(manifest.platforms || {}).some(key => key === prefix || key.startsWith(prefix + '-')), 'Missing platform: ' + prefix);
    }
    for (const item of Object.values(manifest.platforms)) {
        assert.ok(typeof item.signature === 'string' && item.signature.trim(), 'Missing signature');
        const asset = release.assets.find(asset => (asset.url === item.url || asset.browser_download_url === item.url) && asset.size > 0);
        assert.ok(asset, 'Manifest package is not part of this release');
        assert.ok(asset.browser_download_url.startsWith('https://github.com/woofww/WBSplash-Updates/releases/download/' + release.tag_name + '/'), 'Unexpected update download host or repository');
        item.url = asset.browser_download_url;
    }
    manifest.notes = release.body || '';
    return manifest;
}
