import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { homedir } from 'node:os';

const app = fileURLToPath(new URL('..', import.meta.url));
const report = join(app, 'test-output', 'tauri-report.json');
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
await mkdir(join(app, 'test-output'), { recursive: true });
await rm(report, { force: true });
try {
    await run(join(app, 'src-tauri', 'target', 'debug', process.platform === 'win32' ? 'wbsplash.exe' : 'wbsplash'), [], {
        ...process.env, WBSPLASH_NATIVE_SMOKE: '1', WBSPLASH_SMOKE_REPORT: report,
    }, process.env.WBSPLASH_VERIFY_PUBLISHED_UPDATE === '1' ? 240000 : 45000);
} catch (error) {
    if (existsSync(report)) console.error(await readFile(report, 'utf8'));
    throw error;
}
const result = JSON.parse(await readFile(report, 'utf8'));
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
