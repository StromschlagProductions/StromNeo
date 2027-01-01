'use strict';
// Run on the Windows build worker against the actual unpacked application.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const executable = path.resolve('dist/win-unpacked/StromNeo.exe');
const resources = asar.listPackage(path.resolve('dist/win-unpacked/resources/app.asar'));
for (const name of ['emblem.png', 'icon.png', 'icon.ico']) assert.ok(resources.some((entry) => entry.replace(/\\/g, '/').endsWith('/assets/brand/' + name)), 'Packaged brand asset missing: ' + name);
const child = spawn(executable, ['--remote-debugging-port=9347'], { stdio: 'ignore' });
const deadline = setTimeout(() => { console.error('Desktop smoke test timed out'); process.exit(1); }, 120000);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let socket;
let sequence = 0;
const pending = new Map();
async function run() {
  let target;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { const pages = await (await fetch('http://127.0.0.1:9347/json')).json(); target = pages.find((item) => item.type === 'page' && item.url.endsWith('index.html')); } catch { /* still starting */ }
    if (target) break;
    await pause(500);
  }
  assert.ok(target, 'StromNeo did not open its editor window');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const result = JSON.parse(data); const entry = pending.get(result.id);
    if (!entry) return;
    pending.delete(result.id);
    if (result.error) entry.reject(new Error(JSON.stringify(result.error))); else entry.resolve(result.result);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    ready = await evaluate('!!(typeof library !== "undefined" && library && document.body.classList.contains("has-app-menu"))');
    if (ready) break;
    await pause(500);
  }
  assert.ok(ready, 'The library or scalable menu did not initialize');
  await evaluate('(() => { const first = document.getElementById("firstrun"); if (!first.hidden) { document.getElementById("fr-name").value = "StromNeo Test"; document.querySelector(".fr-choice").click(); document.getElementById("fr-done").click(); } })()');
  let welcomeDone = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    welcomeDone = await evaluate('document.getElementById("firstrun").hidden');
    if (welcomeDone) break;
    await pause(250);
  }
  assert.ok(welcomeDone, 'First-run setup did not complete');

  assert.equal(await evaluate('document.querySelector(".stromneo-brand img").naturalWidth > 0 && document.querySelector(".shelf-brand img").naturalWidth > 0'), true, 'Logos failed to load from the packaged app');
  const before = await evaluate('snapZoom(library.uiZoom)');
  await evaluate('document.querySelectorAll("[data-ui-step]")[2].click()');
  await pause(300);
  assert.ok(await evaluate('snapZoom(library.uiZoom)') > before, 'The interface size button did not enlarge the UI');
  assert.equal(await evaluate('(async () => (await window.neo.readLibrary()).uiZoom === library.uiZoom)()'), true, 'Interface size did not persist');
  await evaluate('document.querySelector("#app-menu-items > button").click()');
  await pause(200);
  assert.ok(await evaluate('document.querySelectorAll(".app-menu-panel button").length') > 0, 'File menu failed to open');
  // Run the real Options action through the same bridge as the menu click.
  await evaluate('(async () => { const all = await window.neo.readMenu(); let found; const visit = (items) => items.forEach(item => { if (/^Options/.test(item.label)) found = item; if (item.submenu) visit(item.submenu); }); visit(all); if (!found) throw new Error("Options missing"); await window.neo.runMenu(found.path); })()');
  let optionsReady = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    optionsReady = await evaluate('!!document.querySelector(".options-modal")');
    if (optionsReady) break;
    await pause(250);
  }
  assert.ok(optionsReady, 'Menu action did not open Options');
  assert.equal(await evaluate('document.querySelector("[data-opt=liveSpelling]").checked'), true);
  assert.equal(await evaluate('!!document.querySelector("[data-opt=typewriterSoundEnabled]") && !!document.querySelector("[data-opt=typewriterSoundVolume]")'), true, 'Sound controls missing');
  await evaluate('document.querySelector("[data-opt=typewriterSoundEnabled]").click()');
  await evaluate('(() => { const volume = document.querySelector("[data-opt=typewriterSoundVolume]"); volume.value = "25"; volume.dispatchEvent(new Event("input", {bubbles:true})); volume.dispatchEvent(new Event("change", {bubbles:true})); })()');
  await pause(300);
  assert.equal(await evaluate('(async () => { const saved = await window.neo.readLibrary(); return saved.typewriterSoundEnabled === true && saved.typewriterSoundVolume === .25; })()'), true, 'Sound settings did not persist');
  await evaluate('stromNeoTypingAudio.engine.ready()');
  assert.equal(await evaluate('stromNeoTypingAudio.engine.status()'), 'ready', 'Bundled WAV files failed to decode');

  const picture = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('dist/StromNeo-Windows-UI.png', Buffer.from(picture.data, 'base64'));

  await evaluate('document.querySelector(".options-modal .m-ok").click()');
  await evaluate('(async () => { const meta = await window.neo.createBook({ title: "Sound Test", author: "StromNeo Test" }); await openBook(meta.id); addEntry(0, "chapter"); })()');
  await evaluate('(() => { window.__typewriterPlayed = []; const make = AudioContext.prototype.createBufferSource; AudioContext.prototype.createBufferSource = function() { const source = make.call(this); const start = source.start.bind(source); source.start = (...args) => { window.__typewriterPlayed.push({duration:source.buffer.duration,rate:source.playbackRate.value}); return start(...args); }; return source; }; const body = document.querySelector("#chapters .chapter-body"); body.innerHTML = "<p>AB</p>"; body.focus(); const range = document.createRange(); range.selectNodeContents(body.firstChild); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); })()');
  const press = async (key, code, virtualKey, text) => {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: virtualKey, ...(text ? { text } : {}) });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: virtualKey });
    await pause(100);
  };
  // One trusted key warms up the device audio context. No delayed sound is queued.
  await press('a', 'KeyA', 65, 'a');
  await evaluate('window.__typewriterPlayed = []');
  for (const [key, code, vk, text] of [['a','KeyA',65,'a'],[' ','Space',32,' '],['Enter','Enter',13,'\r'],['Backspace','Backspace',8,null]]) {
    const count = await evaluate('window.__typewriterPlayed.length');
    await press(key, code, vk, text);
    assert.equal(await evaluate('window.__typewriterPlayed.length'), count + 1, 'Expected one sound for ' + key);
  }
  await evaluate('(() => { const body = document.querySelector("#chapters .chapter-body"); body.innerHTML = "<p>AB</p>"; body.focus(); const range = document.createRange(); range.setStart(body.firstChild.firstChild,0); range.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(range); })()');
  await press('Delete','Delete',46,null);
  const sounded = await evaluate('window.__typewriterPlayed');
  assert.equal(sounded.length, 5, 'Delete did not produce its own sound');
  assert.ok(sounded.every((sample) => sample.rate === 1), 'Sample playback speed changed');
  assert.ok(sounded[2].duration > .7 && sounded[2].duration < .9, 'Enter did not use the short carriage return');
  assert.equal(sounded[3].duration, sounded[4].duration, 'Backspace and Delete did not use the same erase sample');
  await evaluate('library.typewriterSoundEnabled = false; stromNeoTypingAudio.configure()');
  await press('z','KeyZ',90,'z');
  assert.equal(await evaluate('window.__typewriterPlayed.length'), 5, 'Sound played while disabled');
  // German Hunspell, the real text editor and OpenThesaurus from the packaged ASAR.
  assert.equal(await evaluate('spellOn'), true, 'Spelling should start automatically');
  await evaluate('changeSpellLanguage("de")');
  assert.equal(await evaluate('library.spellLanguage'), 'de');
  await evaluate(`(() => {
    const body = document.querySelector('#chapters .chapter-body');
    body.innerHTML = '<p>Ein Pudding.</p>';
    body.focus();
    getSelection().collapse(body.querySelector('p').firstChild, 11);
    body.scrollIntoView({block:'center', behavior:'instant'});
  })()`);
  await cdp('Input.insertText', {text:' Zzqwickzz Zzqwickzz'});
  const until = async expression => {
    for (let n = 0; n < 80; n++) {
      if (await evaluate(expression)) return;
      await pause(80);
    }
    throw Error('Timed out: ' + expression + ' / ' + await evaluate('document.querySelector(".synonym-dialog p, .spell-menu")?.innerText || document.querySelector("#chapters .chapter-body").innerText'));
  };
  const errors = `[...(CSS.highlights.get('neo-spell') || [])].filter(r => r.toString() === 'Zzqwickzz').length`;
  await until(errors + ' === 2');
  const menuAt = async (word, last = false) => {
    const point = await evaluate(`(() => {
      const body = document.querySelector('#chapters .chapter-body');
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      let node, found;
      while ((node = walker.nextNode())) {
        const at = node.data.${last ? 'lastIndexOf' : 'indexOf'}(${JSON.stringify(word)});
        if (at < 0) continue;
        const range = new Range();
        range.setStart(node, at + 2); range.setEnd(node, at + 3);
        const box = range.getBoundingClientRect();
        found = {x:box.x + box.width/2,y:box.y + box.height/2};
        if (!${last}) break;
      }
      return found;
    })()`);
    assert.ok(point, 'Word missing: ' + word);
    for (const type of ['mousePressed','mouseReleased']) await cdp('Input.dispatchMouseEvent', {type, ...point, button:'right', clickCount:1});
    await until('!!document.querySelector(".spell-menu")');
  };
  await menuAt('Zzqwickzz');
  await evaluate('document.querySelector("[data-action=ignore]").click()');
  await until(errors + ' === 1');
  await menuAt('Zzqwickzz', true);
  await evaluate('document.querySelector("[data-action=learn]").click()');
  await until(errors + ' === 0');
  assert.ok(await evaluate('(async () => (await window.neo.readLibrary()).customWords.includes("Zzqwickzz"))()'));
  await evaluate('setLiveSpelling(false)');
  assert.equal(await evaluate('CSS.highlights.has("neo-spell")'), false);
  await menuAt('Pudding');
  await evaluate('document.querySelector("[data-action=synonyms]").click()');
  await until('!!document.querySelector(".syn-results section button")');
  await evaluate('[...document.querySelectorAll(".syn-results section button")].find(b => b.textContent === "Creme").click()');
  assert.ok(await evaluate('document.querySelector("#chapters .chapter-body").innerText.includes("Ein Creme")'));
  await evaluate('toggleSpellcheck()');
  assert.equal(await evaluate('spellOn'), true);
  await evaluate('toggleSpellcheck()');
  assert.equal(await evaluate('spellOn'), false);
  await evaluate('setLiveSpelling(true)');
  console.log('German live and manual spelling, ignore once, dictionary, offline synonyms and replacement verified.');
  // Load the real packaged modules offline, then simulate speech and model output.
  assert.equal(await evaluate(`(async () => {
    const audio = new AudioContext({sampleRate:16000});
    await audio.audioWorklet.addModule('dictation/capture.js');
    await audio.close();
    const wasm = await fetch('dictation/runtime/ort-wasm-simd-threaded.asyncify.wasm');
    if (!WebAssembly.validate(await wasm.arrayBuffer())) return 'wasm';
    const worker = new Worker('dictation/worker.js', {type:'module'});
    return new Promise(resolve => {
      worker.onmessage = e => { worker.terminate(); resolve(e.data.type); };
      worker.onerror = e => resolve('worker error: ' + e.message);
    });
  })()`), 'initialized');
  await evaluate(`(() => {
    document.querySelector('.dict-launch').click();
    window.firstWords = document.querySelector('#chapters .chapter-body').innerHTML;
    window.Worker = class {
      postMessage(data) {
        if (data.type === 'load') this.onmessage({data:{type:'ready'}});
        else if (data.partial) {
          this.count = (this.count || 0) + 1;
          const text = this.count === 1 ? 'Halb' : 'Hallo Welt';
          setTimeout(() => this.onmessage({data:{type:'text',id:data.id,text}}), 50);
        }
        else setTimeout(() => this.onmessage({data:{type:'text',id:data.id,text:'Hallo Komma Welt Punkt Neue Zeile Wer Fragezeichen'}}),50);
      }
      terminate(){}
    };
    document.querySelector('.dictation .record').click();
    const body = document.querySelector('#chapters .chapter-body');
    body.focus();
    getSelection().collapse(body.querySelector('p').firstChild, 0);
    const mic = new AudioContext();
    const dest = mic.createMediaStreamDestination();
    const tone = mic.createOscillator();
    tone.connect(dest);
    tone.start();
    mic.resume();
    window.testStream = dest.stream;
    navigator.mediaDevices.getUserMedia = async () => dest.stream;
  })()`);
  await press('0','Numpad0',96,'0');
  const liveLabel = 'document.querySelector(".dict-live").innerText';
  const untilLabel = async expected => {
    for (let i = 0; i < 80; i++) {
      if (await evaluate(liveLabel) === expected) return;
      await pause(40);
    }
    assert.equal(await evaluate(liveLabel), expected);
  };
  await untilLabel('Höre zu …');
  await untilLabel('Halb');
  await untilLabel('Hallo Welt');
  assert.equal(await evaluate('document.querySelector(".dict-live").getBoundingClientRect().width > 0'), true);
  assert.equal(await evaluate('document.querySelector("#chapters .chapter-body").innerHTML === firstWords'), true);
  assert.equal(await evaluate('document.querySelector(".dictation [role=status]").innerText'), 'Mikrofon an');
  await press('0','Numpad0',96,'0');
  await pause(500);
  assert.equal(await evaluate('testStream.getAudioTracks()[0].readyState'), 'ended');
  const dictated = await evaluate('document.querySelector("#chapters .chapter-body").innerText');
  assert.equal(await evaluate('document.querySelector(".dict-live").hidden'), true);
  assert.doesNotMatch(dictated, /Halb|Höre zu|Hallo Welt/);
  assert.match(dictated, /^Hallo, Welt\.\s+Wer\?/);
  await evaluate('document.querySelector(".dictation .unload").click()');
  assert.equal(await evaluate('document.querySelector(".dictation .record").innerText'), 'Whisper laden');
  assert.equal(child.exitCode, null, 'StromNeo exited unexpectedly');
  console.log('Packaged assets, menu, scaling, sound controls, sample decoding, real key sounds, disabled silence and settings persistence verified.');
}
run().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => {
  clearTimeout(deadline);
  if (socket) socket.close();
  try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already stopped */ }
});
