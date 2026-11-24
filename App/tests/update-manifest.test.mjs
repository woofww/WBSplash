import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareManifest } from '../scripts/validate-update.mjs';

function fixture() {
    const release = { tag_name:'v0.2.0', body:'版本更新说明', assets:[1, 2, 3].map(id => ({name:String(id),url:'https://api.github.com/repos/woofww/WBSplash-Updates/releases/assets/'+id, browser_download_url:'https://github.com/woofww/WBSplash-Updates/releases/download/v0.2.0/'+id, size:1024})) };
    return { release, manifest:{version:'0.2.0',platforms:{'windows-x86_64':{url:release.assets[0].url,signature:'signed-win'},'darwin-aarch64':{url:release.assets[1].url,signature:'signed-mac'},'darwin-x86_64':{url:release.assets[2].url,signature:'signed-intel'}}} };
}
test('release metadata becomes public download URLs with real release notes', () => {
    const {manifest,release} = fixture();
    const result = prepareManifest(manifest,release,'0.2.0');
    assert.equal(result.notes,'版本更新说明');
    assert.equal(result.platforms['windows-x86_64'].url,release.assets[0].browser_download_url);
});
test('draft temporary tag becomes the final tagged URL before publishing', () => {
    const {manifest,release} = fixture(); release.draft = true;
    for (const asset of release.assets) asset.browser_download_url = asset.browser_download_url.replace('/v0.2.0/', '/untagged-draft/');
    const result = prepareManifest(manifest,release,'0.2.0');
    assert.equal(result.platforms['windows-x86_64'].url,'https://github.com/woofww/WBSplash-Updates/releases/download/v0.2.0/1');
    release.draft = false;
    const fresh = fixture().manifest;
    assert.throws(()=>prepareManifest(fresh,release,'0.2.0'));
});
test('partial, foreign, unsigned and wrong-version manifests cannot be published', () => {
    for (const mutate of [
        m => {delete m.platforms['darwin-aarch64'];},
        m => {delete m.platforms['darwin-x86_64'];},
        m => {m.platforms['windows-x86_64'].url='https://evil.test/update.exe';},
        m => {m.platforms['windows-x86_64'].signature='';},
        m => {m.version='0.1.0';},
    ]) {
        const {manifest,release}=fixture(); mutate(manifest);
        assert.throws(()=>prepareManifest(manifest,release,'0.2.0'));
    }
});
