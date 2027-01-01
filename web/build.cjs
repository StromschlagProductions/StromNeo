const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve(__dirname, '..');
const out = path.join(src, 'dist/StromNeo');
const read = file => fs.readFileSync(path.join(src, file),'utf8');
const copy = (from, to=from) => fs.cpSync(path.join(src,from),path.join(out,to),{recursive:true});
const write = (file, value) => fs.writeFileSync(path.join(out,file),value);
// Use only tracked renderer files. Local books and privately installed fonts never enter the site.
const tracked = require("node:child_process").execFileSync("git", ["ls-files", "-z", "app", "assets/brand", "assets/audio", "thesaurus", "dictation", "styles.css", "fonts", "covers.js", "manuscript.js", "typewriter-sound.js", "i18n.js", "LICENSE"], {cwd:src, encoding:"utf8"});
for(const file of tracked.split("\0").filter(Boolean)) copy(file);
for(const file of ["transformers.min.js","ort-wasm-simd-threaded.asyncify.wasm","ort-wasm-simd-threaded.asyncify.mjs"]) copy("dictation/runtime/"+file);
copy('node_modules/jszip/dist/jszip.min.js','jszip.min.js');
copy('pocket/www/pocket-spell.js','pocket-spell.js');
const hun = 'node_modules/@farscrl/hunspell-wasm/dist/';
copy(hun+'lib/hunspell.web.mjs','hunspell/hunspell.web.js');
write('hunspell/index.js',read(hun+'index.mjs').replace('import("#hunspell-glue")','import("./hunspell.web.js")'));
copy('node_modules/@farscrl/hunspell-wasm/LICENSE','hunspell/LICENSE');
const labels = {};
for(const [,code,label,pkg] of read('main.js').matchAll(/'([\w-]+)': \{ label: '([^']*)', pkg: '(dictionary-[\w-]+)' \}/g)){
  labels[code]=label;
  for(const name of fs.readdirSync(path.join(src,'node_modules',pkg))) if(/index\.(aff|dic)$|license|copying|readme/i.test(name)) copy('node_modules/'+pkg+'/'+name,'dict/'+code+'/'+name);
}
write('dict/languages.json', JSON.stringify(labels));

// Reuse Pocket's browser spell worker and the desktop importer. Fail the
// build if the shared sections move instead of emitting a broken bridge.
function section(text, start, end) {
  const i = text.indexOf(start), j = text.indexOf(end, i);
  if (i < 0 || j < 0) throw new Error('Missing shared source: ' + start);
  return text.slice(i, j);
}
const pocket = read('pocket/www/pocket-bridge.js');
const main = read('main.js');
const parser = section(main, 'const decodeEntities =', 'function readTextFile(fp)') +
  section(main,'  if (ext === \'.docx\') {','// Same parsing as the picker')
    .replace("const JSZip = require('jszip');", '')
    .replace("fs.readFileSync(fp)", "bytes")
    .replace('readTextFile(fp)', 'decodeText(bytes)');
copy('menu-template.js');
copy('whats-new.json');
const languages = {};
for (const name of fs.readdirSync(path.join(src, 'locales'))) {
  if (/^[a-z]{2,3}(-[A-Z]{2})?\.json$/.test(name)) languages[name.slice(0,-5)] = JSON.parse(read('locales/' + name));
}
const revision = require('node:child_process').execFileSync('git', ['rev-parse','--short','HEAD'], {cwd:src,encoding:'utf8'}).trim();
const bridge = read('web/bridge.js')
  .replace('BUILD_REVISION', revision)
  .replace('/* languages */', () => JSON.stringify(languages))
  .replace('/* spell methods */', () => section(pocket, '    spellCheckWords:', '    appVersion:'))
  .replace('/* spell worker */', () => section(pocket, '  let spellCodes =', '  // No right-click'))
  .replace('/* import helpers */', () => section(parser, 'const decodeEntities =', "  if (ext === '.docx') {"))
  .replace('/* parse file */', () => "let paras = [];\n" + parser.slice(parser.indexOf("  if (ext === '.docx') {"), parser.lastIndexOf('}')));
require('node:vm').compileFunction(bridge);
write('bridge.js',bridge);
write('index.html', read('index.html')
  .replace('lang="en"', 'lang="de"')
  .replace("frame-src 'none'", "frame-src 'self'; base-uri 'none'; form-action 'none'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:")
  .replace('<title>StromNeo</title>', `<title>StromNeo</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#252a2e">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="assets/brand/icon.png">`)
  .replace('<script src="i18n.js">','<script src="jszip.min.js"></script>\n  <script src="menu-template.js"></script>\n  <script src="bridge.js"></script>\n  <script src="i18n.js">')
  .replace('<div id="shelves"', '<div class="web-storage" role="status">Bücher werden nur in diesem Browser gespeichert. Für den Gerätewechsel im Buch „Datei → Buch sichern“ wählen.</div><div id="shelves"'));
fs.appendFileSync(path.join(out,'styles.css'), `
.web-storage { text-align:center; font-size: .95rem; padding: 8px 16px; color: var(--muted); }
.web-failure { position:fixed; z-index:999999; inset:auto 0 0; padding:15px; background:#892721; color:white; text-align:center; }
`);
copy('web/icon-192.png','icon-192.png');
write('manifest.webmanifest', JSON.stringify({
  // Chrome resolves id from the origin. "./" would claim every sibling's root ID.
  name:'StromNeo', short_name:'StromNeo', lang:'de', id:'/StromNeo/', start_url:'./', scope:'./',
  display:'standalone',background_color:'#252a2e',theme_color:'#252a2e',
  icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},
         {src:'assets/brand/icon.png',sizes:'512x512',type:'image/png'}]
}));
write('.nojekyll','');
const files = fs.readdirSync(out,{recursive:true}).filter(f =>
  !['sw.js','.nojekyll'].includes(f) && fs.statSync(path.join(out,f)).isFile()).sort();
const hash = require('node:crypto').createHash('sha256').update(read('web/sw.js'));
for(const f of files) hash.update(f).update(fs.readFileSync(path.join(out,f)));
const shell = files.filter(f => !f.startsWith('dictation/runtime/') &&
  (!f.startsWith('dict/') || /^(dict\/de\/index\.|dict\/languages)/.test(f)) &&
  !/license|readme|copying|\.ico$/i.test(f));
write('sw.js', read('web/sw.js')
  .replace('VERSION_HASH', hash.digest('hex').slice(0,20))
  .replace('/* FILES */', () => JSON.stringify(shell).slice(1,-1)));
