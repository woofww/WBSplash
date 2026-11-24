import assert from 'node:assert/strict';

export function prepareManifest(manifest, release, expectedVersion) {
    assert.equal(manifest.version.replace(/^v/, ''), expectedVersion, 'Manifest version mismatch');
    for (const prefix of ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64']) {
        assert.ok(Object.keys(manifest.platforms || {}).some(key => key === prefix || key.startsWith(prefix + '-')), 'Missing platform: ' + prefix);
    }
    for (const item of Object.values(manifest.platforms)) {
        assert.ok(typeof item.signature === 'string' && item.signature.trim(), 'Missing signature');
        const asset = release.assets.find(asset => (asset.url === item.url || asset.browser_download_url === item.url) && asset.size > 0);
        assert.ok(asset, 'Manifest package is not part of this release');
        const download = new URL(asset.browser_download_url);
        assert.equal(download.origin, 'https://github.com', 'Unexpected update download host');
        const path = download.pathname.split('/');
        assert.ok(path.length === 7 && path.slice(0,5).join('/') === '/woofww/WBSplash-Updates/releases/download', 'Unexpected update repository');
        assert.ok(path[5] === release.tag_name || (release.draft && path[5].startsWith('untagged-')), 'Unexpected release tag');
        assert.equal(decodeURIComponent(path[6]), asset.name, 'Asset name differs from URL');
        item.url = 'https://github.com/woofww/WBSplash-Updates/releases/download/' + encodeURIComponent(release.tag_name) + '/' + encodeURIComponent(asset.name);
    }
    manifest.notes = release.body || '';
    return manifest;
}
