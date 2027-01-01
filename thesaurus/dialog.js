'use strict';

window.StromSynonyms = (() => {
  let worker, sequence = 0;
  const waiting = new Map();
  function ask(word) {
    if (!worker) {
      worker = new Worker('thesaurus/worker.mjs', { type: 'module' });
      worker.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data.answer);
        waiting.delete(data.id);
      };
      worker.onerror = () => {
        worker.terminate();
        worker = null;
        for (const resolve of waiting.values()) resolve();
        waiting.clear();
      };
    }
    return new Promise(resolve => {
      const id = ++sequence;
      waiting.set(id, resolve);
      worker.postMessage({ id, word });
    });
  }

  return function openSynonyms(original, valid, replace) {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal-backdrop synonym-dialog';
    dialog.setAttribute('aria-labelledby', 'synonym-title');
    dialog.innerHTML = `<div class="modal">
      <header><h2 id="synonym-title">Synonyme</h2><button type="button" class="syn-close">Schließen</button></header>
      <form><input type="text" aria-label="Wort" spellcheck="false" maxlength="80"><button class="btn-gold">Nachschlagen</button></form>
      <p role="status"></p><div class="syn-results"></div>
      <footer>OpenThesaurus · Deutsch · Offline</footer>
    </div>`;
    const field = dialog.querySelector('input');
    const status = dialog.querySelector('p');
    const list = dialog.querySelector('.syn-results');
    let ticket = 0;
    function button(parent, word, note, select) {
      const b = document.createElement('button');
      b.textContent = word;
      if (note) {
        const hint = document.createElement('small');
        hint.textContent = ' (' + note + ')';
        b.append(hint);
      }
      b.onclick = select;
      parent.append(b);
    }
    function choose(word) {
      if (!valid()) {
        status.textContent = 'Der Text hat sich geändert. Bitte öffne die Synonyme erneut.';
        return;
      }
      dialog.close();
      replace(word);
    }
    async function lookup(query) {
      const current = ++ticket;
      list.replaceChildren();
      field.value = query;
      if (!query) { status.textContent = 'Gib ein Wort ein.'; return; }
      status.textContent = 'Suche läuft …';
      let answer;
      try { answer = await ask(query); } catch { /* report below */ }
      if (!dialog.open || ticket !== current) return;
      if (!answer) { status.textContent = 'Das Synonymwörterbuch konnte nicht geladen werden.'; return; }
      if (!answer.meanings.length) {
        status.textContent = 'Keine Treffer für „' + query + '“. Versuche es mit der Grundform oder einem ähnlichen Wort.';
        return;
      }
      const changed = answer.base.toLowerCase() !== query.toLowerCase();
      status.textContent = (changed ? 'Gefundene Grundform „' + answer.base + '“. ' : '') +
        'Ein Klick ersetzt „' + original + '“.' + (changed ? ' Prüfe anschließend die Endung.' : '');
      if (answer.also.length) {
        const row = document.createElement('div');
        row.textContent = 'Auch nachschlagen ';
        for (const other of answer.also) button(row, other, '', () => lookup(other));
        list.append(row);
      }
      for (const [index, group] of answer.meanings.entries()) {
        const section = document.createElement('section');
        section.setAttribute('aria-label', 'Bedeutung ' + (index + 1));
        for (const { word, note } of group.words) button(section, word, note, () => choose(word));
        list.append(section);
      }
      list.scrollTop = 0;
    }
    dialog.querySelector('form').onsubmit = e => { e.preventDefault(); lookup(field.value.trim()); };
    dialog.querySelector('.syn-close').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    document.body.append(dialog);
    dialog.showModal();
    lookup(original);
    field.focus();
    field.select();
  };
})();
