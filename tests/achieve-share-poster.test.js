const assert = require('assert');

const calls = [];
const toasts = [];
global.wx = {
  showShareImageMenu(opts) { calls.push(opts); },
  showToast(opts) { toasts.push(opts); }
};
global.getApp = () => ({ globalData: { theme: 'light' }, setTheme() {} });
global.Behavior = (obj) => obj;
let pageDef = null;
global.Page = (def) => { pageDef = def; };

require('../pages/achieve/achieve.js');
const page = Object.assign({}, pageDef, {
  data: { posterPath: 'wxfile://tmp/poster.png' },
  setData() {}
});

page.sharePoster();
assert.strictEqual(calls.length, 1);
assert.strictEqual(calls[0].path, 'wxfile://tmp/poster.png');
assert.strictEqual(calls[0].needShowEntrance, false);

page.data.posterPath = '';
page.sharePoster();
assert.strictEqual(calls.length, 1, 'no poster means no share');

console.log('achieve share poster checks passed');
