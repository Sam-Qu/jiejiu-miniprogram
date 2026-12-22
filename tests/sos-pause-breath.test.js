const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'pages/sos/sos.js'), 'utf8');
const wxml = fs.readFileSync(path.join(root, 'pages/sos/sos.wxml'), 'utf8');

assert.ok(js.indexOf("{ name: '吸气', secs: 4, scale: 1.35 }") >= 0);
assert.ok(js.indexOf("{ name: '屏息', secs: 4, scale: 1.35 }") >= 0);
assert.ok(js.indexOf("{ name: '呼气', secs: 6, scale: 1.0 }") >= 0);
assert.ok(js.indexOf('this.pauseBreath()') >= 0);
assert.ok(js.indexOf('this.resumeTimers(true)') >= 0);
assert.ok(js.indexOf('this.resumeBreath()') >= 0);
assert.ok(js.indexOf('setTimeout(() => this.runPhase(i + 1), left)') >= 0);
assert.ok(js.indexOf('this.runPhase(this._phaseIndex || 0)') >= 0);
assert.ok(wxml.indexOf('transition: transform {{transSecs}}s ease-in-out;') >= 0);

let pageDef = null;
let now = 1000;
const timeouts = [];
const intervals = [];
let nextId = 1;

global.Behavior = (obj) => obj;
global.Page = (def) => { pageDef = def; };
global.getApp = () => ({ globalData: { theme: 'light' } });
global.wx = {
  showToast() {},
  getStorageSync() { return ''; },
  setStorageSync() {},
  removeStorageSync() {}
};
Date.now = () => now;
global.setTimeout = (fn, ms) => {
  const id = nextId++;
  timeouts.push({ id, fn, at: now + (ms || 0), ms: ms || 0 });
  return id;
};
global.clearTimeout = (id) => {
  const i = timeouts.findIndex((t) => t.id === id);
  if (i >= 0) timeouts.splice(i, 1);
};
global.setInterval = (fn, ms) => {
  const id = nextId++;
  intervals.push({ id, fn, every: ms || 0, next: now + (ms || 0) });
  return id;
};
global.clearInterval = (id) => {
  const i = intervals.findIndex((t) => t.id === id);
  if (i >= 0) intervals.splice(i, 1);
};

function flush(ms) {
  const end = now + ms;
  while (true) {
    let due = null;
    timeouts.forEach((t) => {
      if (t.at <= end && (!due || t.at < due.at)) due = t;
    });
    intervals.forEach((t) => {
      if (t.next <= end && (!due || t.next < due.at)) due = { id: t.id, fn: t.fn, at: t.next, interval: t };
    });
    if (!due) break;
    now = due.at;
    if (due.interval) {
      due.interval.next += due.interval.every;
      due.fn();
    } else {
      const i = timeouts.findIndex((t) => t.id === due.id);
      if (i >= 0) timeouts.splice(i, 1);
      due.fn();
    }
  }
  now = end;
}

require(path.join(root, 'pages/sos/sos.js'));
assert.ok(pageDef);

function makePage() {
  const page = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.assign(this.data, patch); },
    syncTheme() {},
    getTabBar() { return null; }
  });
  return page;
}

const page = makePage();
page.start();
assert.strictEqual(page.data.phase, '吸气');
assert.strictEqual(page.data.transSecs, 4);
assert.strictEqual(timeouts[0].ms, 4000);

flush(2000);
assert.strictEqual(page.data.phase, '吸气');
const remainBeforeHide = page.data.remain;
page.onHide();
assert.strictEqual(page.data.transSecs, 0);
assert.ok(page.data.scale > 1 && page.data.scale < 1.35, 'circle should freeze between start and inhale target');
assert.strictEqual(timeouts.length, 0);
assert.strictEqual(intervals.length, 0);

flush(10000);
assert.strictEqual(page.data.remain, remainBeforeHide, 'time away must not count down');
assert.strictEqual(page.data.phase, '吸气');

page.onShow();
assert.strictEqual(page.data.phase, '吸气');
assert.strictEqual(page.data.scale, 1.35);
assert.ok(Math.abs(page.data.transSecs - 2) < 0.001, 'resume transition should use remaining phase time');
assert.strictEqual(timeouts.length, 1);
assert.strictEqual(timeouts[0].ms, 2000, 'resume must continue the leftover 2s, not restart 4s');

flush(1000);
assert.strictEqual(page.data.phase, '吸气');
const firstFrozen = 1.175;
page.onHide();
assert.strictEqual(page.data.transSecs, 0);
assert.ok(page.data.scale > firstFrozen + 0.02, 'second pause must keep moving toward the inhale target');
assert.ok(page.data.scale < 1.35);
assert.strictEqual(timeouts.length, 0);
const secondFrozen = page.data.scale;
const remainBeforeSecondAway = page.data.remain;
flush(5000);
assert.strictEqual(page.data.remain, remainBeforeSecondAway, 'second absence must not count down');
page.onShow();
assert.strictEqual(page.data.phase, '吸气');
assert.strictEqual(page.data.scale, 1.35);
assert.ok(Math.abs(page.data.transSecs - 1) < 0.001);
assert.strictEqual(timeouts[0].ms, 1000, 'second resume must keep the leftover 1s');
flush(999);
assert.strictEqual(page.data.phase, '吸气');
flush(1);
assert.strictEqual(page.data.phase, '屏息');
assert.strictEqual(timeouts[0].ms, 4000);
assert.ok(secondFrozen > firstFrozen);

function pauseTwice(page, phaseName, firstMs, secondMs, moving) {
  assert.strictEqual(page.data.phase, phaseName);
  flush(firstMs);
  page.onHide();
  const first = page.data.scale;
  flush(3000);
  page.onShow();
  assert.strictEqual(page.data.phase, phaseName);
  flush(secondMs);
  page.onHide();
  const second = page.data.scale;
  if (moving === 'shrink') assert.ok(second < first - 0.01, phaseName + ' second pause should keep shrinking');
  else assert.ok(Math.abs(second - first) < 0.001, phaseName + ' hold should stay at the same size');
  assert.ok(timeouts.length === 0);
  page.onShow();
  return second;
}

timeouts.length = 0;
intervals.length = 0;
const holdPage = makePage();
holdPage.start();
flush(4000);
assert.strictEqual(holdPage.data.phase, '屏息');
pauseTwice(holdPage, '屏息', 1500, 1000, 'hold');
assert.ok(Math.abs(holdPage.data.transSecs - 1.5) < 0.001);
assert.strictEqual(timeouts[0].ms, 1500);

timeouts.length = 0;
intervals.length = 0;
const exhalePage = makePage();
exhalePage.start();
flush(8000);
assert.strictEqual(exhalePage.data.phase, '呼气');
pauseTwice(exhalePage, '呼气', 2000, 1000, 'shrink');
assert.ok(exhalePage.data.scale === 1);
assert.ok(Math.abs(exhalePage.data.transSecs - 3) < 0.001);
assert.strictEqual(timeouts[0].ms, 3000);

timeouts.length = 0;
intervals.length = 0;
const fresh = makePage();
fresh.start();
flush(4000);
assert.strictEqual(fresh.data.phase, '屏息');
assert.strictEqual(fresh.data.transSecs, 4);

assert.ok(fs.readFileSync(path.join(root, 'utils/sync.js'), 'utf8').indexOf("name: 'recordSync'") >= 0);
console.log('sos pause breath checks passed');
