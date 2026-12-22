const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

const home = readJson('pages/index/index.json');
assert.notStrictEqual(home.navigationBarTitleText, '戒酒', 'home nav title must not stay 戒酒');
assert.ok(String(home.navigationBarTitleText || '').indexOf('戒酒') < 0, 'home nav title must not contain 戒酒');
assert.ok(String(home.navigationBarTitleText || '').trim() === '' || /^\s+$/.test(home.navigationBarTitleText) || home.navigationBarTitleText === '\u3000', 'home nav title should be blank');

const homeWxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
assert.ok(homeWxml.indexOf('class="head-title">戒酒</text>') >= 0, 'in-page 戒酒 beside the logo must stay');

const homeJs = fs.readFileSync(path.join(root, 'pages/index/index.js'), 'utf8');
assert.ok(homeJs.indexOf('setNavigationBarTitle') >= 0, 'home should clear the nav title when shown');

assert.strictEqual(readJson('app.json').window.navigationBarTitleText, '戒酒');
assert.strictEqual(readJson('pages/settings/settings.json').navigationBarTitleText, '设置');
assert.strictEqual(readJson('pages/records/records.json').navigationBarTitleText, '记录');
assert.strictEqual(readJson('pages/achieve/achieve.json').navigationBarTitleText, '成就');
assert.strictEqual(readJson('pages/sos/sos.json').navigationBarTitleText, '想喝了 · SOS');
assert.strictEqual(readJson('pages/setup/setup.json').navigationBarTitleText, '开始戒酒');
assert.strictEqual(readJson('pages/privacy/privacy.json').navigationBarTitleText, '隐私与免责说明');

console.log('home nav title checks passed');
