'use strict';

(() => {
  const panel = document.createElement('section');
  panel.className = 'dictation';
  panel.hidden = true;
  panel.innerHTML = '<header><strong>Diktieren · Deutsch</strong><button class="close-dict" aria-label="Schließen und pausieren">×</button></header>' +
    '<p class="intro">Whisper Large V3 Turbo lädt beim ersten Mal rund 560 MB von Hugging Face. Die Erkennung läuft lokal auf deiner Grafikkarte (WebGPU). Das Modell bleibt im Cache. Das Mikrofon startet erst mit „Start“.</p>' +
    '<p role="status"></p><button class="record"></button> <button class="unload">Entladen</button>' +
    '<p>Cursor ins Kapitel setzen. Start und Pause auch mit <b>Num 0</b>.</p>' +
    '<label><input type="checkbox" checked> Sprachbefehle</label>' +
    '<details><summary>Befehle anzeigen</summary>Punkt, Komma, Fragezeichen, Ausrufezeichen, Doppelpunkt, Semikolon, neue oder nächste Zeile, neuer Absatz.</details>' +
    '<div class="recovery" hidden><p>Bitte prüfen und an der gewünschten Stelle einfügen.</p><textarea readonly aria-label="Noch nicht eingefügter Text"></textarea><button>Am Cursor einfügen</button></div>';
  document.body.append(panel);
  const el = selector => panel.querySelector(selector);
  const launch = document.createElement('button');
  launch.className = 'dict-launch';
  launch.textContent = 'Diktieren';
  document.querySelector('.app-ui-size').before(launch);
  const record = el('.record'), unload = el('.unload'), status = el('[role=status]');
  const recovery = el('.recovery'), draft = el('textarea');
  let worker, ready = false, session, target, progress = '', message = '';
  let next = 0;
  const queue = [];
  // Outside the editable tree: provisional hypotheses must never enter undo,
  // word counts, backups or the saved chapter.
  const live = document.createElement('div');
  live.className = 'dict-live';
  live.hidden = true;
  live.setAttribute('aria-hidden', 'true');
  document.body.append(live);
  let frameId = 0;
  function placeLive() {
    frameId = 0;
    if ((!session && !queue.length) || panel.hidden || !unchanged()) {
      live.hidden = true;
      return;
    }
    const rect = getSelection().getRangeAt(0).getBoundingClientRect();
    const box = rect.height ? rect : caretRect() || target.body.getBoundingClientRect();
    const page = target.body.getBoundingClientRect();
    const top = document.getElementById('app-menubar')?.getBoundingClientRect().bottom || 0;
    live.hidden = box.bottom < top || box.top > innerHeight;
    if (live.hidden) return;
    const style = getComputedStyle(target.body);
    live.style.fontFamily = style.fontFamily;
    live.style.fontSize = style.fontSize;
    const right = Math.min(innerWidth - 8, page.right);
    const left = Math.max(8, Math.min(box.left, right - 180));
    live.style.maxWidth = Math.max(150, right - left) + 'px';
    live.style.left = left + 'px';
    const height = live.offsetHeight;
    const y = box.top + (box.height - Math.min(height, parseFloat(style.lineHeight) || box.height)) / 2;
    live.style.top = Math.max(top, Math.min(innerHeight - height - 5, y)) + 'px';
    live.scrollTop = live.scrollHeight;
  }
  function schedulePlacement() {
    if (!frameId && (session || queue.length)) frameId = requestAnimationFrame(placeLive);
  }
  window.addEventListener('resize', schedulePlacement);
  document.addEventListener('scroll', e => { if (e.target !== live) schedulePlacement(); }, true);
  function showLive() {
    const words = queue[0]?.words || session?.words;
    const label = queue.length ? 'Erkenne …' : session?.active ? 'Höre zu …' : 'Mikrofon startet …';
    live.textContent = words || label;
    live.classList.toggle('listening', !words);
    live.classList.toggle('finishing', !!queue.length);
    if (frameId) cancelAnimationFrame(frameId);
    placeLive();
  }

  // Whisper processes one request at a time. Never queue previews. If a
  // sentence ends mid-preview, run its complete recording immediately after.
  let preview = null;
  function requestPreview(snapshot) {
    if (!session?.active || preview || queue.length) return;
    const audio = snapshot();
    preview = { id: ++next, owner: session, commands: el('input').checked };
    worker.postMessage({ type: 'take', id: preview.id, partial: true, audio }, [audio.buffer]);
  }
  function previewResult(data) {
    const { owner, commands } = preview;
    preview = null;
    const words = dictationText(data.text || '', commands).trim();
    if (queue.length) {
      if (words) queue[0].words = words;
      sendNext();
    } else if (session === owner && words) session.words = words;
    showLive();
  }
  function render() {
    const active = session?.active;
    launch.textContent = active ? '● Pause' : 'Diktieren';
    launch.classList.toggle('live', !!active);
    launch.setAttribute('aria-expanded', String(!panel.hidden));
    el('.intro').hidden = !!worker;
    unload.hidden = !worker;
    unload.disabled = !!queue.length || !!session;
    unload.textContent = ready ? 'Entladen' : 'Abbrechen';
    record.disabled = !!worker && !ready || !session && !!queue.length;
    record.textContent = !worker ? 'Whisper laden' : !ready ? 'Lädt …' : session ? 'Ⅱ Pause' : '● Start';
    record.classList.toggle('live', !!active);
    status.textContent = message || (!worker ? '' : !ready ? progress : session ? active ? 'Mikrofon an' : 'Mikrofon wird geöffnet …' : 'Mikrofon aus');
    if (queue.length) status.textContent += ' · Erkennung läuft …';
    recovery.hidden = !draft.value;
    showLive();
  }
  function caret() {
    const body = document.activeElement;
    const sel = getSelection();
    if (!book || isScript() || !body.matches('#chapters .chapter-body') || !body.isContentEditable ||
        !body.getClientRects().length || !sel.isCollapsed || !body.contains(sel.anchorNode)) return null;
    return { body, bookId: book.id, node: sel.anchorNode, offset: sel.anchorOffset };
  }
  function unchanged() {
    const here = caret();
    return here && target && here.body === target.body && here.bookId === target.bookId &&
      here.node === target.node && here.offset === target.offset;
  }
  function insert(text) {
    const range = getSelection().getRangeAt(0).cloneRange();
    const block = range.startContainer.parentElement.closest('p') || target.body;
    range.setStart(block, 0);
    const left = range.toString();
    if (left && !/[\s»›(]$/.test(left) && !/^[.,?!:;\n]/.test(text)) text = ' ' + text;
    // Use the normal input and undo path. Never replace a selection.
    const ok = document.execCommand('insertText', false, text);
    target = caret();
    return ok;
  }
  function release() {
    const old = session;
    if (!old) return;
    old.active = false;
    old.stream?.getTracks().forEach(track => track.stop());
    old.context?.close().catch(() => {});
    old.frames.flush();
    session = null;
  }
  function pause(note = '') {
    release();
    message = note;
    if (note) panel.hidden = false;
    render();
  }
  function unloadModel(note = '') {
    worker?.terminate();
    worker = null;
    preview = null;
    ready = false;
    queue.length = 0;
    pause(note);
  }
  function sendNext() {
    const item = queue[0];
    if (item) worker.postMessage({ type: 'take', id: item.id, audio: item.audio }, [item.audio.buffer]);
  }
  function enqueue(audio) {
    if (!ready) return;
    queue.push({ audio, words: session?.words, id: ++next, commands: el('input').checked });
    if (session) session.words = '';
    if (queue.length === 1 && !preview) sendNext();
    if (queue.length >= 5 && session?.active) pause('Erkennung kommt nicht nach. Bitte kurz warten.');
    render();
  }
  function result(data) {
    if (preview && data.id === preview.id) return previewResult(data);
    const item = queue[0];
    if (!item || item.id !== data.id) return;
    queue.shift();
    sendNext();
    const text = dictationText(data.text || '', item.commands);
    if (!text) pause('Abschnitt nicht erkannt. Bitte wiederholen.');
    else if (draft.value || !unchanged() || !insert(text)) {
      draft.value += (draft.value ? ' ' : '') + text;
      pause('Diktat angehalten. Text wartet auf Einfügen.');
    }
    render();
  }
  function load() {
    message = '';
    progress = 'Grafikkarte wird geprüft …';
    try {
      worker = new Worker('dictation/worker.js', { type: 'module' });
      worker.onerror = () => unloadModel('Whisper konnte nicht ausgeführt werden.');
      worker.onmessage = ({ data }) => {
        if (data.type === 'failed') return unloadModel('Whisper konnte nicht starten. ' + data.problem);
        if (data.type === 'progress') progress = 'Geladen: ' + Math.round(data.loaded / 1048576) + ' MB';
        if (data.type === 'starting') progress = 'Whisper wird vorbereitet …';
        if (data.type === 'ready') ready = true;
        if (data.type === 'text') result(data);
        render();
      };
      worker.postMessage({ type: 'load' });
    } catch { unloadModel('Whisper konnte nicht geladen werden.'); }
    render();
  }
  async function toggle() {
    if (session) return pause();
    if (!ready || queue.length) return;
    if (draft.value) return pause('Bitte zuerst den wartenden Text einfügen.');
    target = caret();
    if (!target) return pause('Bitte den Cursor ohne Markierung in einen Romantext setzen.');
    message = '';
    const current = session = { frames: speechFrames(enqueue, requestPreview) };
    render();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== current) return stream.getTracks().forEach(track => track.stop());
      current.stream = stream;
      stream.getAudioTracks()[0].onended = () => {
        if (session === current) pause('Mikrofon getrennt.');
      };
      const context = current.context = new AudioContext({ sampleRate: 16000 });
      await context.audioWorklet.addModule('dictation/capture.js');
      await context.resume();
      if (session !== current) return;
      if (!unchanged()) return pause('Bitte den Cursor erneut setzen.');
      const node = new AudioWorkletNode(context, 'strom-capture', { channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = ({ data }) => { if (session === current) current.frames.push(data); };
      context.createMediaStreamSource(stream).connect(node).connect(context.destination);
      current.active = true;
      render();
    } catch {
      if (session === current) pause('Mikrofon nicht verfügbar. Bitte Gerät und Mikrofonfreigabe prüfen.');
    }
  }
  for (const button of [launch, ...panel.querySelectorAll('button')]) {
    button.addEventListener('mousedown', e => e.preventDefault());
  }
  launch.onclick = () => {
    if (session) return pause();
    panel.hidden = !panel.hidden;
    render();
  };
  record.onclick = () => worker ? toggle() : load();
  unload.onclick = () => unloadModel('Whisper entladen.');
  el('.close-dict').onclick = () => { panel.hidden = true; pause(); };
  el('.recovery button').onclick = () => {
    target = caret();
    if (!target || !insert(draft.value)) return pause('Bitte den Cursor ohne Markierung ins Kapitel setzen.');
    draft.value = '';
    pause();
  };
  window.addEventListener('keydown', e => {
    if (!ready || panel.hidden || e.code !== 'Numpad0' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        (!session && !caret())) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) toggle();
  }, true);
  window.addEventListener('blur', () => { if (session) pause(); });
  document.addEventListener('selectionchange', () => {
    if (session && !unchanged()) pause('Pause wegen Cursorwechsel.');
  });
  document.addEventListener('focusin', () => {
    if (session && document.activeElement !== target?.body) pause();
  });
  render();
})();
