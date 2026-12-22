const assert = require('assert');

const storage = {};
const jumps = [];
const toasts = [];
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync(k) { delete storage[k]; },
  showToast(opts) { toasts.push(opts); },
  switchTab(opts) { jumps.push(opts && opts.url); }
};
global.getApp = () => ({ globalData: { theme: 'light' }, setTheme() {} });
global.Behavior = (obj) => obj;
let pageDef = null;
global.Page = (def) => { pageDef = def; };

const store = require('../utils/store.js');
store.save({
  settings: Object.assign(store.defaultSettings(), { startDate: store.todayStr(), bottlePrice: 500, dailyMl: 150 }),
  checkins: {},
  cravings: [],
  setupDone: true
}, { settings: true });

require('../pages/settings/settings.js');
const page = Object.assign({}, pageDef, {
  data: JSON.parse(JSON.stringify(pageDef.data)),
  setData(patch) { Object.keys(patch).forEach(k => { this.data[k] = patch[k]; }); },
  syncTheme() {}
});
page.onShow();

page.data.s = Object.assign({}, page.data.s, { bottleMl: 0 });
page.save();
assert.deepStrictEqual(jumps, [], 'validation failure must stay on settings');
assert.strictEqual(toasts[toasts.length - 1].title, '请填写合理的单瓶容量');

page.onShow();
const rawSet = wx.setStorageSync;
wx.setStorageSync = function () { throw new Error('full'); };
page.save();
wx.setStorageSync = rawSet;
assert.deepStrictEqual(jumps, [], 'save failure must stay on settings');
assert.strictEqual(toasts[toasts.length - 1].title, '保存失败，请检查存储空间');

page.onShow();
page.data.s = Object.assign({}, page.data.s, { bottlePrice: 500 });
page.save();
assert.deepStrictEqual(jumps, ['/pages/index/index'], 'successful save must open home');
assert.strictEqual(toasts[toasts.length - 1].title, '已保存');
assert.strictEqual(store.load().settings.bottlePrice, 500);

console.log('settings save home checks passed');
