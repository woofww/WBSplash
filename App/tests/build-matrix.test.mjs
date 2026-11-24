import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMatrix } from '../scripts/build-matrix.mjs';

test('manual builds select one platform; automated releases retain Windows and both Mac architectures', () => {
    assert.deepEqual(buildMatrix('workflow_dispatch', 'windows').include.map(row => row.platform), ['Windows']);
    const mac = buildMatrix('workflow_dispatch', 'macos').include;
    assert.equal(mac.length, 2);
    assert.equal(mac[0].package_arch, 'ARM64');
    assert.equal(mac[0].build_args, '--target aarch64-apple-darwin');
    assert.equal(mac[1].package_arch, 'X64');
    assert.equal(mac[1].build_args, '--target x86_64-apple-darwin');
    assert.equal(mac[1].binary_arch, 'x86_64');
    assert.deepEqual(buildMatrix('workflow_dispatch', 'macos-intel').include, [mac[1]]);
    for (const event of ['push', 'pull_request']) assert.equal(buildMatrix(event, 'macos', 'refs/tags/v0.2.4').include.length, 3);
    assert.equal(buildMatrix('workflow_dispatch', 'all').include.length, 3);
    assert.throws(() => buildMatrix('workflow_dispatch', 'linux'));
});
