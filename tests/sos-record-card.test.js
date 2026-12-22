const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const js = fs.readFileSync(path.join(root, 'pages/sos/sos.js'), 'utf8');

const countAt = wxml.indexOf('class="count"');
const recordAt = wxml.indexOf('记录这次渴望');
const reasonAt = wxml.indexOf('你为什么戒酒');
const saveAt = wxml.indexOf('>保存记录</button>');

assert.ok(countAt >= 0 && recordAt > countAt, 'record card should follow the countdown');
assert.ok(reasonAt > recordAt, 'record card should sit above the reason card');
assert.ok(saveAt > recordAt && saveAt < reasonAt, 'save button should stay inside the record card');
assert.strictEqual(wxml.split('记录这次渴望').length - 1, 1);
assert.ok(wxml.indexOf('刚才的强度：{{intensity}} / 10') >= 0);
assert.ok(wxml.indexOf('最后喝了吗？') >= 0);
assert.ok(wxml.indexOf('bindtap="saveRecord"') >= 0);
assert.ok(wxml.indexOf('wx:if="{{done}}"') >= 0);
assert.ok(wxml.indexOf('我好些了，结束') >= 0);
assert.ok(wxml.indexOf('{{remainText}}') >= 0);

assert.ok(js.indexOf("remainText: '0:00'") < 0);
assert.ok(js.indexOf('用时 ') >= 0);
assert.ok(js.indexOf('this.finish(true)') >= 0);
assert.ok(js.indexOf('this.finish(false)') >= 0);
assert.ok(js.indexOf('saveRecord()') >= 0);
assert.ok(js.indexOf("phase: '准备好了\\n就开始'") >= 0);
assert.ok(js.indexOf('done: false') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

function pad(n) { return n < 10 ? '0' + n : '' + n; }
function usedText(remain, completed, total) {
  const left = completed ? 0 : Math.max(0, remain || 0);
  const elapsed = Math.min(total, total - left);
  return '用时 ' + Math.floor(elapsed / 60) + ':' + pad(elapsed % 60);
}
assert.strictEqual(usedText(1, true, 600), '用时 10:00');
assert.strictEqual(usedText(582, false, 600), '用时 0:18');
assert.strictEqual(usedText(1, true, 180), '用时 3:00');
assert.strictEqual(usedText(162, false, 180), '用时 0:18');
assert.ok(js.indexOf('total - left') >= 0);
assert.ok(js.indexOf('this.data.sessionSecs') >= 0);

console.log('sos record card checks passed');
