const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const homeWxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
const sosWxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const settingsWxml = fs.readFileSync(path.join(root, 'pages/settings/settings.wxml'), 'utf8');
const setupWxml = fs.readFileSync(path.join(root, 'pages/setup/setup.wxml'), 'utf8');
const recordsWxml = fs.readFileSync(path.join(root, 'pages/records/records.wxml'), 'utf8');
const achieveWxml = fs.readFileSync(path.join(root, 'pages/achieve/achieve.wxml'), 'utf8');
const homeWxss = fs.readFileSync(path.join(root, 'pages/index/index.wxss'), 'utf8');
const sosWxss = fs.readFileSync(path.join(root, 'pages/sos/sos.wxss'), 'utf8');
const settingsWxss = fs.readFileSync(path.join(root, 'pages/settings/settings.wxss'), 'utf8');
const setupWxss = fs.readFileSync(path.join(root, 'pages/setup/setup.wxss'), 'utf8');
const appWxss = fs.readFileSync(path.join(root, 'app.wxss'), 'utf8');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));

assert.ok(homeWxml.indexOf('>今日打卡</button>') >= 0);
assert.ok(homeWxml.indexOf('>保存打卡</button>') >= 0);
assert.ok(sosWxml.indexOf('开始呼吸 · {{durationMin}} 分钟') >= 0);
assert.ok(sosWxml.indexOf('>保存记录</button>') >= 0);
assert.ok(sosWxml.indexOf('start-btn') >= 0);
assert.ok(sosWxml.indexOf('>我好些了，结束</button>') >= 0);
assert.ok(sosWxml.indexOf('class="btn-gold main-btn stop-btn"') >= 0);
assert.ok(sosWxml.indexOf('btn-ghost main-btn stop-btn') < 0);
assert.ok(sosWxml.indexOf('stop-btn') >= 0);
assert.ok(settingsWxml.indexOf('>保存设置</button>') >= 0);
assert.ok(setupWxml.indexOf('>就这样，开始</button>') >= 0);
assert.ok(recordsWxml.indexOf('>记一次想喝</button>') >= 0);
assert.ok(recordsWxml.indexOf('>保存</button>') >= 0);
assert.ok(achieveWxml.indexOf('>生成海报</button>') >= 0);
assert.ok(achieveWxml.indexOf('>分享给朋友</button>') >= 0);
assert.ok(achieveWxml.indexOf('>保存到相册</button>') >= 0);

function ruleBody(css, selector) {
  const re = new RegExp(selector.replace('.', '\\.') + '\\s*\\{([^}]+)\\}');
  const m = css.match(re);
  assert.ok(m, 'missing rule ' + selector);
  return m[1];
}

[
  [homeWxss, '.checkin'],
  [sosWxss, '.start-btn'],
  [sosWxss, '.stop-btn'],
  [settingsWxss, '.main-btn'],
  [setupWxss, '.main-btn']
].forEach(([css, sel]) => {
  const body = ruleBody(css, sel);
  assert.ok(body.indexOf('display: flex') >= 0, sel + ' should flex-center text');
  assert.ok(body.indexOf('align-items: center') >= 0, sel + ' should center vertically');
  assert.ok(body.indexOf('justify-content: center') >= 0, sel + ' should center horizontally');
  assert.ok(/padding:\s*0/.test(body), sel + ' should clear button padding');
});

assert.ok(settingsWxss.indexOf('height: 92rpx') >= 0);
assert.ok(setupWxss.indexOf('height: 96rpx') >= 0);

assert.ok(appWxss.indexOf('--bg: #F4F8F6') >= 0);
assert.ok(appWxss.indexOf('--primary: #2F9E86') >= 0);
assert.ok(appWxss.indexOf('.btn-gold { background: var(--primary); color: var(--on-primary);') >= 0);
assert.ok(appWxss.indexOf('.btn-ghost { background: transparent; border: 2rpx solid var(--line); color: var(--text-sub);') >= 0);
assert.ok(sosWxss.indexOf('height: 96rpx') >= 0);
assert.strictEqual(appJson.style, 'v2');
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('button center checks passed');
