// ICNS supports PNG payloads. Reuse the existing raster exports of the application's original icon.
import { readFile, writeFile } from 'node:fs/promises';
const chunks = [];
for (const [type, size] of [['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]]) {
    const png = await readFile(new URL(`../assets/icon-${size}.png`, import.meta.url));
    const header = Buffer.alloc(8);
    header.write(type, 0, 'ascii');
    header.writeUInt32BE(png.length + 8, 4);
    chunks.push(header, png);
}
const header = Buffer.alloc(8);
header.write('icns', 0, 'ascii');
header.writeUInt32BE(8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0), 4);
await writeFile(new URL('../assets/icon.icns', import.meta.url), Buffer.concat([header, ...chunks]));
console.log('Generated assets/icon.icns from existing icon PNGs.');
