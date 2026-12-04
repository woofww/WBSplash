import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, mkdir, rm, realpath, lstat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, relative, isAbsolute } from 'node:path';
import { homedir } from 'node:os';

const app = fileURLToPath(new URL('..', import.meta.url));
const temp = join(await realpath(join(app,'..')), 'Temp');
for (const directory of [temp,join(temp,'Reports'),join(temp,'Native-smoke')]) {
    if (existsSync(directory)) assert.ok(!(await lstat(directory)).isSymbolicLink(),'Test directory must not be a link');
    await mkdir(directory,{recursive:true});
}
const runRoot = join(temp,'Native-smoke',`Run-${Date.now()}-${process.pid}`);
await mkdir(runRoot);
const report = join(temp,'Reports','tauri-report.json');
const cargoInstalled = join(homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo');
const cargo = existsSync(cargoInstalled) ? cargoInstalled : 'cargo';
function run(command, args, env = process.env, timeout = 600000) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { cwd: app, env, stdio: 'inherit' });
        const timer = setTimeout(() => { child.kill(); reject(Error(`Timed out: ${command}`)); }, timeout);
        child.on('error', error => { clearTimeout(timer); reject(error); });
        child.on('exit', code => { clearTimeout(timer); code === 0 ? resolve() : reject(Error(`${command} exited ${code}`)); });
    });
}
await run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit']);
await run(process.execPath, ['node_modules/vite/bin/vite.js', 'build']);
await run(cargo, ['build', '--manifest-path', 'src-tauri/Cargo.toml', '--features', 'native-smoke']);
await rm(report, { force: true });
try {
    await run(join(app, 'src-tauri', 'target', 'debug', process.platform === 'win32' ? 'wbsplash.exe' : 'wbsplash'), [], {
        ...process.env, WBSPLASH_NATIVE_SMOKE: '1', WBSPLASH_SMOKE_ROOT: runRoot, WBSPLASH_SMOKE_REPORT: report,
        TEMP:runRoot, TMP:runRoot, TMPDIR:runRoot,
    }, process.env.WBSPLASH_VERIFY_PUBLISHED_UPDATE === '1' ? 240000 : 240000);
} catch (error) {
    if (existsSync(report)) console.error(await readFile(report, 'utf8'));
    throw error;
}
const result = JSON.parse(await readFile(report, 'utf8'));
assert.equal(await realpath(result.testPaths.root),await realpath(runRoot),'Native test must use the requested workspace directory');
for (const key of ['config','images','metadata','pictures']) {
    const child=relative(await realpath(runRoot),await realpath(result.testPaths[key]));
    assert.ok(child && !child.startsWith('..') && !isAbsolute(child),`Test ${key} must stay within this run`);
}
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
