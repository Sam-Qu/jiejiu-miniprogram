const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const tab = fs.readFileSync(path.join(root, 'custom-tab-bar/index.js'), 'utf8');

assert.deepStrictEqual(app.pages.filter(p => p.indexOf('pages/ai') === 0), []);
assert.strictEqual(app.tabBar.list.length, 4);
assert.deepStrictEqual(app.tabBar.list.map(i => i.text), ['首页', '记录', 'SOS', '成就']);
assert.ok(!app.permission['scope.record']);
assert.ok(app.permission['scope.writePhotosAlbum']);
assert.ok(tab.indexOf('pages/ai') < 0);
assert.ok(tab.indexOf('AI伙伴') < 0);

['pages/index/index.wxml', 'pages/records/records.wxml', 'pages/sos/sos.wxml',
  'pages/achieve/achieve.wxml', 'pages/settings/settings.wxml', 'pages/setup/setup.wxml',
  'pages/privacy/privacy.wxml', 'custom-tab-bar/index.wxml', 'custom-tab-bar/index.js'
].forEach(file => {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(!/AI|语音聊天|按住说话|AI伙伴/.test(text), file + ' still mentions AI');
});

console.log('no-ai preview checks passed');
