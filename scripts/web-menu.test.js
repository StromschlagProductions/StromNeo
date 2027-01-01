'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const menu = require('../menu-template.js');

// Windows-only entries. Everything else, including future additions and
// feature gates, must resolve to the same command in the web edition.
const native = new Set([
  'File/Export/Paperback for KDP…', 'File/Email Draft to Myself', 'File/Email Settings…',
  'File/Cover Art…', 'File/Library Folder…', 'File/Quit',
  'Window/Minimize', 'Window/Zoom', 'Window/Close'
]);

function commands(web, featuresState, script, open = true) {
  let sent;
  const items = menu({
    t:key => key, web, isMac:false, isWin:true, featuresState, bookOpenState:open,
    scriptState:{ on:script, element:'action' }, viewState:{ dropCap:'fantasy', bodyFont:'Georgia', pageTheme:'paper' },
    pagesState:{paged:true,twoUp:false}, pageWidthState:'regular', typewriterState:true,
    pageKey:(accelerator,click) => ({accelerator,click}),
    toggleFullscreen:() => { sent = 'fullscreen'; }, pocketInfo:() => { sent = 'pocket'; },
    sendToWindow:msg => { sent = msg; }
  });
  const result = {};
  function walk(entries, prefix) {
    for (const item of entries) {
      if (item.visible === false || item.type === 'separator') continue;
      const path = prefix + item.label.replace('&&','&');
      if (item.submenu) { walk(item.submenu, path + '/'); continue; }
      if (!web && native.has(path)) continue;
      assert.ok(!result[path], 'duplicate entry ' + path);
      sent = item.role;
      if (item.click) item.click();
      assert.ok(sent, 'no target for ' + path);
      result[path] = [sent, item.type, item.checked, item.accelerator, item.enabled];
    }
  }
  walk(items,'');
  return result;
}

const features = ['exports','formatting','focus','pages','poetry','penNames','covers'];

for (const [mode, script, open] of [['shelf',false,false],['novel',false,true],['script',true,true]]) {
  test('Windows and web commands, menu paths and checkmarks agree on ' + mode, () => {
    for (let mask = 0; mask < 2 ** features.length; mask++) {
      const state = Object.fromEntries(features.map((key,i) => [key, !!(mask & (1 << i))]));
      const expected = commands(false,state,script,open);
      const actual = commands(true,state,script,open);
      assert.deepEqual(actual, expected);
      assert.equal(!!actual['Format/Drop Cap Style/Fantasy'], !script);
      if (!script) {
        assert.equal(actual['Format/Drop Cap Style/Fantasy'][2], true);
        assert.equal(!!actual['Format/Align Paragraph/Left'], !!state.formatting);
        assert.equal(!!actual['Format/Show Pages'], !!state.pages);
        assert.equal(!!actual['View/Focus Mode/Sentence'], !!state.focus);
        assert.equal(!!actual['File/Export/Manuscript Format…'], !!state.exports);
      }
    }
  });
}
