const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const js = fs.readFileSync(path.join(root, 'pages/sos/sos.js'), 'utf8');

assert.ok(wxml.indexOf('想喝了？先陪它待一会儿') >= 0);
assert.ok(wxml.indexOf('十分钟') < 0);
assert.ok(wxml.indexOf('duration-row') >= 0);
assert.ok(wxml.indexOf('{{item}} 分钟') >= 0);
assert.ok(wxml.indexOf('bindtap="pickDuration"') >= 0);
assert.ok(wxml.indexOf('wx:if="{{!running && !done}}" class="duration-row"') >= 0);
assert.ok(wxml.indexOf('开始呼吸 · {{durationMin}} 分钟') >= 0);

assert.ok(js.indexOf('const DURATIONS = [3, 5, 10]') >= 0);
assert.ok(js.indexOf('const DEFAULT_MIN = 10') >= 0);
assert.ok(js.indexOf('durationMin: DEFAULT_MIN') >= 0);
assert.ok(js.indexOf('pickDuration(e)') >= 0);
assert.ok(js.indexOf('if (this.data.running || this.data.done) return') >= 0);
assert.ok(js.indexOf('remain: secs') >= 0);
assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);

console.log('sos duration checks passed');
