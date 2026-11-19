import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function buildMatrix(event, platform = 'all', ref = '') {
    const release = event === 'push' && ref.startsWith('refs/tags/v');
    const selected = event === 'workflow_dispatch' && !release ? platform : 'all';
    if (!['all', 'windows', 'macos'].includes(selected)) throw Error('Unknown build platform');
    const include = [
        { os: 'windows-latest', platform: 'Windows', bundles: 'nsis', build_args: '', bundle_dir: 'release', package_arch: 'X64' },
        { os: 'macos-15-intel', platform: 'macOS', bundles: 'app,dmg', build_args: '--target aarch64-apple-darwin', bundle_dir: 'aarch64-apple-darwin/release', package_arch: 'ARM64' },
    ].filter(row => selected === 'all' || row.platform.toLowerCase() === selected);
    return { include };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const matrix = buildMatrix(process.env.GITHUB_EVENT_NAME, process.env.BUILD_PLATFORM || 'all', process.env.GITHUB_REF);
    appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(matrix)}\n`);
}
