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
assert.ok(!fs.existsSync(path.join(root, 'pages/ai')));
assert.ok(fs.readFileSync(path.join(root, 'utils/privacy.js'), 'utf8').indexOf('scope.record') < 0);
assert.ok(fs.readFileSync(path.join(root, 'utils/privacy.js'), 'utf8').indexOf('ensureRecord') < 0);
assert.ok(tab.indexOf('pages/ai') < 0);
assert.ok(tab.indexOf('AI伙伴') < 0);
assert.ok(tab.indexOf("text: 'SOS'") >= 0);
assert.ok(tab.indexOf("icon: 'SOS'") < 0);
assert.ok(tab.indexOf('想喝了') < 0);

const home = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
assert.ok(home.indexOf('身体正在恢复') >= 0);
assert.ok(home.indexOf('清醒 {{st.soberDays}}') >= 0);
assert.ok(home.indexOf('以上为一般科普口径') < 0);
assert.ok(fs.readFileSync(path.join(root, 'pages/achieve/achieve.wxml'), 'utf8').indexOf('不构成医疗建议') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'custom-tab-bar/index.wxml'), 'utf8').indexOf('sos-btn') < 0);

const sosJs = fs.readFileSync(path.join(root, 'pages/sos/sos.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(root, 'pages/settings/settings.js'), 'utf8');
assert.ok(sosJs.indexOf('privacy.copyText') >= 0);
assert.ok(sosJs.indexOf('requirePrivacy().then') < 0);
assert.ok(settingsJs.indexOf('exportData') < 0);
assert.ok(settingsJs.indexOf('requirePrivacy().then') < 0);
assert.ok(fs.readFileSync(path.join(root, 'pages/privacy/privacy.wxml'), 'utf8').indexOf('拒酒话') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'pages/privacy/privacy.wxml'), 'utf8').indexOf('不会要求你点登录') >= 0);
assert.ok(fs.existsSync(path.join(root, 'cloudfunctions/sync/index.js')));
assert.ok(fs.existsSync(path.join(root, 'cloudfunctions/recordSync/index.js')));

['pages/index/index.wxml', 'pages/records/records.wxml', 'pages/sos/sos.wxml',
  'pages/achieve/achieve.wxml', 'pages/settings/settings.wxml', 'pages/setup/setup.wxml',
  'pages/privacy/privacy.wxml', 'custom-tab-bar/index.wxml', 'custom-tab-bar/index.js'
].forEach(file => {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(!/AI|语音聊天|按住说话|AI伙伴/.test(text), file + ' still mentions AI');
});

console.log('no-ai preview checks passed');
