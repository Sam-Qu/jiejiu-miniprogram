const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const wxss = fs.readFileSync(path.join(root, 'pages/sos/sos.wxss'), 'utf8');
const appWxss = fs.readFileSync(path.join(root, 'app.wxss'), 'utf8');
const settingsWxml = fs.readFileSync(path.join(root, 'pages/settings/settings.wxml'), 'utf8');
const achieveWxml = fs.readFileSync(path.join(root, 'pages/achieve/achieve.wxml'), 'utf8');
const privacyWxml = fs.readFileSync(path.join(root, 'pages/privacy/privacy.wxml'), 'utf8');

assert.ok(wxml.indexOf('class="btn-gold main-btn stop-btn" bindtap="stopEarly">我好些了，结束</button>') >= 0);
assert.ok(wxml.indexOf('btn-ghost') < 0);

function ruleBody(css, selector) {
  const re = new RegExp(selector.replace('.', '\\.') + '\\s*\\{([^}]+)\\}');
  const m = css.match(re);
  assert.ok(m, 'missing rule ' + selector);
  return m[1];
}

const stop = ruleBody(wxss, '.stop-btn');
assert.ok(stop.indexOf('display: flex') >= 0);
assert.ok(stop.indexOf('align-items: center') >= 0);
assert.ok(stop.indexOf('justify-content: center') >= 0);
assert.ok(/padding:\s*0/.test(stop));
assert.ok(wxss.indexOf('.stop-btn::after { border: none; }') >= 0);

assert.ok(appWxss.indexOf('.btn-gold { background: var(--primary); color: var(--on-primary); font-weight: 700;') >= 0);
assert.ok(appWxss.indexOf('--primary: #2F9E86') >= 0);
assert.ok(appWxss.indexOf('--primary: #4FC3A8') >= 0);
assert.ok(appWxss.indexOf('--on-primary: #0F1A1C') >= 0);
assert.ok(appWxss.indexOf('.btn-ghost { background: transparent; border: 2rpx solid var(--line); color: var(--text-sub);') >= 0);

assert.ok(settingsWxml.indexOf('导出数据') < 0);
assert.ok(settingsWxml.indexOf('bindtap="exportData"') < 0);
assert.ok(settingsWxml.indexOf('bindtap="resetAll"') >= 0);
assert.ok(achieveWxml.indexOf('class="btn-ghost" style="margin-top:16rpx;" bindtap="savePoster"') >= 0);
assert.ok(privacyWxml.indexOf('class="btn-ghost"') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('sos stop button checks passed');
