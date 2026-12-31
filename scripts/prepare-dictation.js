// Download only the three pinned browser assets, never run package install scripts.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const manifest = require('../dictation/manifest.json');
const ort = 'ort-wasm-simd-threaded.asyncify';
for (const [pkg, files] of [
  ['@huggingface/transformers@' + manifest.transformersVersion, { transformers: 'transformers.min.js' }],
  ['onnxruntime-web@' + manifest.onnxruntimeWebVersion, { mjs: ort + '.mjs', wasm: ort + '.wasm' }]
]) {
  const valid = (bytes, key) => createHash('sha256').update(bytes).digest('hex') === manifest[key];
  const folder = 'dictation/runtime/';
  fs.mkdirSync(folder, { recursive: true });
  if (Object.entries(files).every(([key, file]) => fs.existsSync(folder + file) && valid(fs.readFileSync(folder + file), key))) continue;
  const archive = execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--silent', '--ignore-scripts', '--pack-destination', require('node:os').tmpdir(), pkg], { encoding: 'utf8' }).trim();
  for (const [key, file] of Object.entries(files)) {
    const data = execFileSync('tar', ['-xOf', require('node:path').join(require('node:os').tmpdir(), archive), 'package/dist/' + file], { maxBuffer: 64 * 1024 * 1024 });
    if (!valid(data, key)) throw Error('Unexpected dictation runtime: ' + file);
    fs.writeFileSync(folder + file, data);
  }
}
