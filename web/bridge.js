(() => {
'use strict';
if (!window.isSecureContext && location.protocol === 'http:') {
  location.replace(location.href.replace(/^http:/, 'https:'));
  return;
}
const de = Object.assign({}, /* German */);
const outstanding = new Set();
let failed = false;

function warning(message) {
  let node = document.querySelector('.web-failure');
  if (!node) {
    node = document.createElement('div');
    node.className = 'web-failure';
    node.role = 'alert';
    document.body.append(node);
  }
  node.textContent = message;
}

// A second editor with stale metadata could undo the first one's changes.
const db = new Promise((resolve, reject) => {
  function open() {
    const request = indexedDB.open('StromNeo-Web', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }
  if (!navigator.locks) return open();
  navigator.locks.request('StromNeo-Web', { ifAvailable: true }, lock => {
    if (!lock) {
      document.body.textContent = '';
      warning('StromNeo ist schon geöffnet. Schließe das andere Fenster und lade diese Seite neu.');
      return;
    }
    open();
    return new Promise(() => {}); // held until the document closes
  }).catch(reject);
});
db.catch(() => warning('StromNeo kann den lokalen Speicher nicht öffnen. Prüfe die Website-Daten in Chrome.'));
function transaction(mode, start) {
  const operation = db.then(database => new Promise((resolve, reject) => {
    const tx = database.transaction('files', mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error || Error('Speichern abgebrochen'));
    try { start(tx.objectStore('files'), value => { result = value; }); }
    catch (error) { tx.abort(); reject(error); }
  }));
  if (mode === 'readwrite') {
    outstanding.add(operation);
    operation.then(() => outstanding.delete(operation), () => {
      outstanding.delete(operation);
      failed = true;
      warning('Speichern fehlgeschlagen. Lass das Fenster offen und exportiere deinen Text über Datei → Word.');
    });
  }
  return operation;
}
const range = prefix => IDBKeyRange.bound(prefix, prefix + '\uffff');
const get = (key, fallback = null) => transaction('readonly', (s, done) => {
  const r = s.get(key);
  r.onsuccess = () => done(r.result ?? fallback);
});
const put = (key, value) => transaction('readwrite', (s, done) => { s.put(value, key); done(true); });
const keys = prefix => transaction('readonly', (s, done) => {
  const r = s.getAllKeys(range(prefix));
  r.onsuccess = () => done(r.result);
});
const savePage = (key, value, expected, notes = false) => transaction('readwrite', (s, done) => {
  const r = s.get(key);
  r.onsuccess = () => {
    const old = r.result;
    if (old && old !== value && typeof expected === 'string' && old !== expected) {
      if (!notes) return done({ conflict: old });
      const kept = key + '.bak-' + crypto.randomUUID();
      s.put(old, kept);
      done({ kept });
    } else done(true);
    s.put(value, key);
  };
});

function pending() {
  return outstanding.size || Object.keys(chapterChain).length || Object.keys(auxPending).length ||
    Object.keys(sidecarPending).length || (book && metaSaveRetry.has(book.id));
}
window.addEventListener('load', () => {
  // Runs after the shared editor has flushed its debounce timers.
  window.addEventListener('beforeunload', e => {
    if (failed || pending()) { e.preventDefault(); e.returnValue = true; }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() =>
      warning('Offline-Start nicht verfügbar. Bitte beim nächsten Start die Verbindung prüfen.'));
  }
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (book) flushAllSaves();
  }
}, true);

async function backup() {
  const id = book.id;
  flushAllSaves();
  for (let i = 0; pending() && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50));
  if (failed || pending() || book?.id !== id) throw Error('Speicherung noch nicht abgeschlossen.');
  const files = await transaction('readonly', (s, done) => {
    const result = [];
    const cursor = s.openCursor(range(id + '/'));
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return done(result);
      result.push([row.key.slice(id.length + 1), row.value]);
      row.continue();
    };
  });
  const name = safeName(book.title) + '-' + new Date().toISOString().slice(0, 10);
  await exportSave({ format: 'stromneo', defaultName: name, content: JSON.stringify({ version: 1, files }) });
  toast('Buchsicherung zum Download übergeben.');
}

async function restore() {
  const [file] = await pick('.stromneo');
  if (!file) return;
  const data = JSON.parse(await file.text());
  const files = new Map(data.files);
  const meta = files.get('book.json');
  if (data.version !== 1 || !Array.isArray(meta?.chapterOrder) || typeof meta.title !== 'string' ||
      meta.chapterOrder.some(ch => !/^ch-[\w-]+$/.test(ch) || typeof files.get('chapters/' + ch + '.html') !== 'string') ||
      [...files.keys()].some(k => typeof k !== 'string' || !/^[\w.\-/ ]+$/.test(k) || k.includes('..'))) {
    throw Error('Unvollständige oder ungültige StromNeo-Sicherung.');
  }
  if (!confirm('Nur eigene Sicherungen öffnen. „' + meta.title + '“ als neues Buch ins Regal stellen?')) return;
  const shelf = shelvesFor(currentAuthor().id).find(s => !isBound(s));
  if (!shelf) throw Error('Lege zuerst ein freies Regal an.');
  meta.id = 'book-' + crypto.randomUUID();
  delete meta.uuid;
  const updated = structuredClone(library);
  updated.shelves.find(s => s.id === shelf.id).bookIds.unshift(meta.id);
  await transaction('readwrite', s => {
    for (const [k, v] of files) s.add(v, meta.id + '/' + k);
    s.put(updated, 'library.json');
  });
  shelf.bookIds.unshift(meta.id);
  await renderShelves();
  toast('Als eigenes Buch wiederhergestellt.');
}

const drops = new Map();
function pathForFile(file) {
  const key = crypto.randomUUID() + '/' + file.name;
  drops.set(key, file);
  setTimeout(() => drops.delete(key), 60000);
  return key;
}
function pick(accept, multiple = false) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.oncancel = () => resolve([]);
    input.onchange = () => resolve([...input.files]);
    input.click();
  });
}
function decodeText(bytes) {
  if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
/* import helpers */
async function parseFile(file) {
  const fp = file.name;
  const name = fp.replace(/\.[^.]+$/, '');
  const ext = fp.slice(name.length).toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (['.fdx', '.fountain'].includes(ext)) return { name, script: ext.slice(1), source: decodeText(bytes) };
  if (!['.docx', '.txt', '.md'].includes(ext)) throw Error('Dieses Format wird nicht unterstützt.');
  /* parse file */
}
async function importFiles(files) {
  const results = [];
  for (const source of files) {
    const file = drops.get(source) || source;
    try { results.push(await parseFile(file)); }
    catch (e) { results.push({ name: file.name, error: e.message }); }
  }
  return results;
}
const coverUrl = value => /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';
async function setCover(id, source) {
  const file = drops.get(source) || source;
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.9);
}
async function exportSave({format,defaultName,content,zipEntries}) {
  if (format === 'pdf') return printHtml(content);
  let blob;
  if (zipEntries) {
    const zip = new JSZip();
    for(const entry of zipEntries) zip.file(entry.path,entry.content,{base64:!!entry.base64,compression:entry.store?'STORE':'DEFLATE'});
    blob=await zip.generateAsync({type:'blob'});
  } else blob=new Blob([content],{type:'application/octet-stream'});
  const a=document.createElement('a');
  a.download=defaultName+'.'+format;
  a.href=URL.createObjectURL(blob);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  return a.download;
}
async function printHtml(html) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'position:fixed;left:-200vw;top:0;width:100vw;height:100vh';
  const loaded = new Promise(resolve => { frame.onload = resolve; });
  frame.srcdoc = html;
  document.body.append(frame);
  try {
    await loaded;
    await frame.contentDocument.fonts.ready;
    frame.contentWindow.print();
  } finally { frame.remove(); }
}

let callback;
const menu = [
  ['Datei', ['Bücherregal','shelf'], ['Buch sichern …','backup'], ['Sicherung öffnen …','restore'],
    ['Momentaufnahme','snapshot'], ['Buch importieren …','import'], ['Kapitel importieren …','importChapters'],
    ['Zurück ins Regal …','reshelve'], ['Word (.docx)','export','docx'], ['Text (.txt)','export','txt'],
    ['EPUB','export','epub'], ['Drucken / PDF …','export','pdf'], ['Optionen …','options']],
  ['Bearbeiten', ['Rückgängig','edit','undo'], ['Wiederherstellen','edit','redo'],
    ['Suchen und Ersetzen','find'], ['Rechtschreibdurchgang','spellcheck']],
  ['Ansicht', ['Warmgrau','pageTheme','warm-gray'], ['StromSkript Dunkel','pageTheme','stromscript-dark'],
    ['StromSkript Hell','pageTheme','stromscript'], ['Nacht','pageTheme','night'], ['Seitenansicht','pagedView'],
    ['Schreibmaschinenmodus','typewriter'], ['Vollbild','fullscreen']],
  ['Schrift', ['Charter ITC Std','bodyFont','Charter ITC Std'], ['Georgia','bodyFont','Georgia'],
    ['Andere Schrift …','bodyFontPick'], ['Schrift vergrößern','fontSize',1], ['Schrift verkleinern','fontSize',-1]],
  ['Werkzeuge', ['Statistik','stats'], ['Optionen …','options'], ['Tastenkürzel','help']]
];
function enabled(type) {
  if (!library?.firstRunDone) return false;
  if (['shelf','backup','snapshot','importChapters','export','find','spellcheck','edit'].includes(type)) return !!book;
  if (['import','reshelve','restore'].includes(type)) return !book;
  return true;
}
const neo = window.neo = {
  platform:'web', paper:'A4', i18n:{locale:'de',dict:de,base:{}},
  appVersion:async() => 'Web', isPackaged:() => false, logError:console.error,
  libraryPath:async() => 'Browser',
  readLibrary:() => get('library.json', {
    authorName:'', penNames:[], firstRunDone:false, pageTheme:'stromscript', spellLanguage:'de',
    shelves:[{id:'shelf-1',name:'Works in Progress',bookIds:[]}]
  }),
  writeLibrary:lib => put('library.json', structuredClone(lib)),
  createBook:async opts => {
    const id = 'book-' + crypto.randomUUID(), date = new Date().toISOString();
    const meta = {id, title:opts.title || 'Ohne Titel', author:opts.author || '', subtitle:'', created:date,
      modified:date, chapterOrder:[], coverSeed:Math.floor(Math.random()*100000), lastPosition:null};
    await put(id + '/book.json', meta);
    navigator.storage?.persist?.().catch(() => {});
    return meta;
  },
  listBooks:async() => Promise.all((await keys('book-')).filter(k => k.endsWith('/book.json')).map(k => get(k))),
  readBookMeta:id => get(id + '/book.json'),
  writeBookMeta:(id, meta, known) => {
    const copy = structuredClone(meta);
    return transaction('readwrite', (s, done) => {
      const key = id + '/book.json';
      const r = s.get(key);
      r.onsuccess = () => {
        if (known && r.result) {
          const unseen = r.result.chapterOrder.filter(k => !known.includes(k));
          if (unseen.length) return done({ unseen });
        }
        copy.modified = new Date().toISOString();
        s.put(copy, key);
        done(copy.modified);
      };
    });
  },
  deleteBook:id => transaction('readwrite', (s,done) => {
    const r = s.openCursor(range(id + '/'));
    r.onsuccess = () => {
      const row = r.result;
      if (!row) return done(true);
      s.put(row.value, 'trash/' + row.key);
      row.delete();
      row.continue();
    };
  }),
  readChapter:async(id,ch) => {
    const html = await get(id + '/chapters/' + ch + '.html');
    if (html === null) throw Error('Kapitel fehlt');
    return html;
  },
  writeChapter:(id,ch,html,expected) => savePage(id + '/chapters/' + ch + '.html',html,expected),
  deleteChapter:(id,ch) => transaction('readwrite', (s,done) => {
    const key = id + '/chapters/' + ch + '.html';
    const r = s.get(key);
    r.onsuccess = () => {
      if (r.result) s.put(r.result, id + '/removed/' + ch + '-' + Date.now());
      s.delete(key);
      done(true);
    };
  }),
  readAux:(id,name) => get(id + '/' + name + '.html',''),
  writeAux:(id,name,html,expected) => savePage(id + '/' + name + '.html',html,expected,true),
  readJSON:(id,name,fallback) => get(id + '/' + name + '.json',fallback),
  writeJSON:(id,name,value) => put(id + '/' + name + '.json',structuredClone(value)),
  snapshotList:async id => {
    const prefix = id + '/snapshots/', groups = new Map();
    for (const key of await keys(prefix)) {
      const [name,file] = key.slice(prefix.length).split('/');
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(file);
    }
    return [...groups].map(([name,files]) => ({name,files}));
  },
  snapshotRead:(id,name,f) => get(id + '/snapshots/' + name + '/' + f),
  snapshotWrite:(id,name,f,text) => transaction('readwrite',(s,done) => {
    const key = id + '/snapshots/' + name + '/' + f;
    const r = s.getKey(key);
    r.onsuccess = () => {
      if (r.result) return done(false);
      s.add(text,key);
      done(true);
    };
  }),
  snapshotRemove:(id,name) => transaction('readwrite',(s,done) => {
    s.delete(range(id + '/snapshots/' + name + '/'));
    done(true);
  }),
  exportSave, importFiles, pathForFile, coverUrl, setCover,
  importPick:async opts => importFiles(await pick(opts?.chapters ? '.docx,.txt,.md' : '.docx,.txt,.md,.fdx,.fountain',true)),
  pickCover:async() => (await pick('image/jpeg,image/png,image/webp'))[0],
  readCover:async(id,value) => coverUrl(value) ? {base64:value.split(',')[1], mime:'image/jpeg', ext:'jpg'} : null,
  removeCover:async() => true, // image is stored in the book metadata
  hasSecret:async() => false,
  printManuscript:({html}) => printHtml(html),
  fullscreenToggle:() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
  fullscreenEscape:async() => {
    if (!document.fullscreenElement) return false;
    await document.exitFullscreen();
    return true;
  },
  wordEdit:async action => {
    if (action !== 'paste') return document.execCommand(action);
    try { document.execCommand('insertText', false, await navigator.clipboard.readText()); }
    catch { toast('Zum Einfügen Strg+V verwenden.'); }
  },
  onMenu:fn => { callback = fn; }, menuReady:() => {},
  readMenu:async() => menu.map(([label,...items],i) => ({
    label, path:[i], enabled:true, submenu:items.map(([label,type,value]) =>
      ({label, enabled:enabled(type), path:[type,value], accelerator:''}))
  })),
  runMenu:async([type,value]) => {
    if (!enabled(type)) return;
    if (type === 'shelf') return backToShelf();
    if (type === 'fullscreen') return neo.fullscreenToggle();
    if (type === 'edit') return document.execCommand(value);
    if (type === 'backup' || type === 'restore') {
      try { await (type === 'backup' ? backup() : restore()); }
      catch (error) { toast('Fehler bei der Buchsicherung. ' + error.message, 8000); }
      return;
    }
    return callback({type,value,format:value});
  },
  /* spell methods */
};
/* spell worker */
})();
