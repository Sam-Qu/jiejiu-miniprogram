const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const wxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');
const wxss = fs.readFileSync(path.join(root, 'pages/sos/sos.wxss'), 'utf8');
const js = fs.readFileSync(path.join(root, 'pages/sos/sos.js'), 'utf8');

assert.ok(wxml.indexOf('breath-ring') >= 0);
assert.ok(wxml.indexOf('breath-ring-hole') >= 0);
assert.ok(wxml.indexOf('conic-gradient') >= 0);
assert.ok(wxml.indexOf('{{ringDeg}}') >= 0);
assert.ok(wxml.indexOf('class="breath"') >= 0);
assert.ok(wxml.indexOf('{{phase}}') >= 0);
assert.ok(wxml.indexOf('class="count"') >= 0);
assert.ok(wxml.indexOf('{{remainText}}') >= 0);
assert.ok(wxml.indexOf('transform: scale({{scale}})') >= 0);

assert.ok(wxss.indexOf('conic-gradient') < 0);
assert.ok(wxss.indexOf('.breath-ring') >= 0);
assert.ok(wxss.indexOf('var(--primary)') >= 0);
assert.ok(wxss.indexOf('var(--track)') >= 0);
assert.ok(wxss.indexOf('@keyframes') < 0);
assert.ok(wxss.indexOf('animation:') < 0);

assert.ok(js.indexOf('ringDeg: 360') >= 0);
assert.ok(js.indexOf('ringDeg: ringDeg(r, this.data.sessionSecs)') >= 0);
assert.ok(js.indexOf('ringDeg: 0') >= 0);
assert.ok(js.indexOf('stopAll()') >= 0);
assert.ok(js.indexOf('this._paused = true') >= 0);

function ringDeg(remain, total) {
  const span = total || 1;
  const left = Math.max(0, Math.min(span, remain || 0));
  return Math.round(left / span * 360);
}
assert.strictEqual(ringDeg(600, 600), 360);
assert.strictEqual(ringDeg(571, 600), 343);
assert.strictEqual(ringDeg(180, 180), 360);
assert.strictEqual(ringDeg(90, 180), 180);
assert.strictEqual(ringDeg(0, 300), 0);
assert.ok(js.indexOf('left / span * 360') >= 0);
assert.ok(js.indexOf('ringDeg(r, this.data.sessionSecs)') >= 0);

console.log('sos ring checks passed');
