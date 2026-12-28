'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const bridge = source.slice(source.indexOf('// A renderer menu shares'), source.indexOf('function buildMenu()'));
function menu() {
  const handlers = new Map();
  const calls = [];
  const win = { setMenuBarVisibility: (v) => calls.push(['visible', v]), webContents: { focus: () => calls.push('focus'), copy: () => calls.push('copy') } };
  const context = vm.createContext({ ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, BrowserWindow: { fromWebContents: () => win }, process: { platform: 'win32' }, app: {} });
  vm.runInContext(bridge, context);
  return { calls, handlers, context, install(items, templates) {
    context.items = items; context.templates = templates;
    vm.runInContext('stromNeoMenu = { items }; stromNeoTemplate = templates;', context);
  }, run(steps) { return handlers.get('menu:run')({ sender: {} }, steps); } };
}
test('the scalable menu uses the live label, checked state and nested command path', () => {
  const m = menu();
  m.install([{ label: '&View', enabled: true, submenu: { items: [{ label: 'Paper', type: 'radio', checked: true, enabled: true }] } }], []);
  const data = JSON.parse(JSON.stringify(m.handlers.get('menu:read')()));
  assert.equal(data[0].label, 'View');
  assert.deepEqual(data[0].submenu[0].path, [0, 0]);
  assert.equal(data[0].submenu[0].checked, true);
});
test('a menu action gets the toggled checkbox state', () => {
  const m = menu(); let checked;
  m.install([{ label: 'Pages', enabled: true, type: 'checkbox', checked: false }], [{ click: (item) => { checked = item.checked; } }]);
  m.run([0]); assert.equal(checked, true);
});
test('invalid paths and disabled actions never run', () => {
  const m = menu(); let calls = 0;
  m.install([{ enabled: false }], [{ click: () => { calls++; } }]);
  for (const steps of [null, [], ['0'], [-1], [1], [0], [0, 0], Array(9).fill(0)]) m.run(steps);
  assert.equal(calls, 0);
});
test('the standard copy command returns focus to the writing window', () => {
  const m = menu(); m.install([{ enabled: true, role: 'copy' }], [{}]); m.run([0]);
  assert.deepEqual(m.calls, ['focus', 'copy']);
});
test('the native menu hides only after the renderer reports it is ready', () => {
  const m = menu(); assert.deepEqual(m.calls, []); m.handlers.get('menu:ready')({ sender: {} });
  assert.deepEqual(m.calls, [['visible', false]]);
});
