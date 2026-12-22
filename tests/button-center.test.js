const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const homeWxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
const sosWxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const homeWxss = fs.readFileSync(path.join(root, 'pages/index/index.wxss'), 'utf8');
const sosWxss = fs.readFileSync(path.join(root, 'pages/sos/sos.wxss'), 'utf8');
const appWxss = fs.readFileSync(path.join(root, 'app.wxss'), 'utf8');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));

assert.ok(homeWxml.indexOf('>今日打卡</button>') >= 0);
assert.ok(sosWxml.indexOf('>开始呼吸 · 10 分钟</button>') >= 0);
assert.ok(sosWxml.indexOf('start-btn') >= 0);

function ruleBody(css, selector) {
  const re = new RegExp(selector.replace('.', '\\.') + '\\s*\\{([^}]+)\\}');
  const m = css.match(re);
  assert.ok(m, 'missing rule ' + selector);
  return m[1];
}

['.checkin', '.start-btn'].forEach(sel => {
  const body = ruleBody(sel === '.checkin' ? homeWxss : sosWxss, sel);
  assert.ok(body.indexOf('display: flex') >= 0, sel + ' should flex-center text');
  assert.ok(body.indexOf('align-items: center') >= 0, sel + ' should center vertically');
  assert.ok(body.indexOf('justify-content: center') >= 0, sel + ' should center horizontally');
  assert.ok(/padding:\s*0/.test(body), sel + ' should clear button padding');
});

assert.ok(appWxss.indexOf('--bg: #F4F8F6') >= 0);
assert.ok(appWxss.indexOf('--primary: #2F9E86') >= 0);
assert.ok(appWxss.indexOf('.btn-gold { background: var(--primary); color: var(--on-primary);') >= 0);
assert.strictEqual(appJson.style, 'v2');
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('button center checks passed');
