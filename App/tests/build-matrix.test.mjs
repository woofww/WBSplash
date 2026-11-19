import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMatrix } from '../scripts/build-matrix.mjs';

test('manual builds select one platform; automated releases always retain both', () => {
    assert.deepEqual(buildMatrix('workflow_dispatch', 'windows').include.map(row => row.platform), ['Windows']);
    const mac = buildMatrix('workflow_dispatch', 'macos').include;
    assert.equal(mac.length, 1);
    assert.equal(mac[0].package_arch, 'ARM64');
    assert.equal(mac[0].build_args, '--target aarch64-apple-darwin');
    for (const event of ['push', 'pull_request']) assert.equal(buildMatrix(event, 'macos', 'refs/tags/v0.2.4').include.length, 2);
    assert.equal(buildMatrix('workflow_dispatch', 'all').include.length, 2);
    assert.throws(() => buildMatrix('workflow_dispatch', 'linux'));
});
