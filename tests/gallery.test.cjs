const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const manifest = require('../paseo-plugin.json');
const root = path.resolve(__dirname, '..');

test('FolderKit serves the expanded Chinese gallery separately from the English gallery', () => {
  const en = manifest.media;
  const zh = manifest.translations['zh-CN'].media;
  assert.deepEqual(manifest.translations.zh, manifest.translations['zh-CN']);
  assert.equal(zh.length, 12);
  assert.equal(en[0], zh[0]);
  assert.equal(zh.filter(file => en.includes(file)).length, 1);
  const topic = file => path.basename(file).replace(/-(en|zh-cn|desktop)(?=[.])/, '');
  assert.deepEqual(en.map(topic), ['folderkit.png','folders.png','drag-and-drop.gif','tabs.png','progress.png','subtasks.png']);
  assert.deepEqual(zh.map(topic), ['folderkit.png','folders.png','hosts.png','projects.png','drag-and-drop.gif','tabs.png','servers.png','views.png','progress.png','subtasks.png','appearance.png','mobile.png']);
  assert.ok(zh.slice(1).every(file => file.includes('-zh-cn.')));
  for (const list of [en, zh]) {
    assert.equal(list.length, new Set(list).size);
    for (const file of list) {
      const full = path.resolve(root, file);
      assert.ok(fs.readdirSync(path.dirname(full)).includes(path.basename(full)), 'Exact case: ' + file);
      const data = fs.readFileSync(full);
      const gif = file.endsWith('.gif');
      assert.equal(gif ? data.toString('ascii',0,3) : data.toString('ascii',1,4), gif ? 'GIF' : 'PNG');
      const w = gif ? data.readUInt16LE(6) : data.readUInt32BE(16);
      const h = gif ? data.readUInt16LE(8) : data.readUInt32BE(20);
      assert.equal(w*10, h*16, file);
    }
  }
});

test('localized summaries match the plugin, sidebar and documentation', () => {
  const strings = fs.readFileSync(path.join(root, 'client/i18n.ts'), 'utf8');
  for (const [entry, suffix] of [[manifest, ''], [manifest.translations['zh-CN'], '.zh-CN']]) {
    // The marketplace name is localized; the sidebar picker uses one English title.
    assert.ok(strings.includes(entry.description));
    for (const name of ['OVERVIEW', 'README']) {
      const doc = fs.readFileSync(path.join(root, name + suffix + '.md'), 'utf8');
      assert.ok(doc.includes(entry.name));
      assert.ok(doc.includes('**FolderKit · Chat Folders**'));
      assert.ok(doc.includes(suffix ? '**侧边栏**' : '**Sidebar**'));
      assert.ok(doc.includes(entry.description));
    }
  }
});
