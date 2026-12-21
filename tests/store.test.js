// 本地数据层单测：不依赖微信开发者工具，用内存 mock 模拟 wx.storage。
const assert = require('assert');
const storage = {};
global.wx = {
  getStorageSync(key) { return storage[key]; },
  setStorageSync(key, val) { storage[key] = JSON.parse(JSON.stringify(val)); },
  removeStorageSync(key) { delete storage[key]; }
};

const store = require('../utils/store.js');

function reset() {
  Object.keys(storage).forEach(k => delete storage[k]);
}

reset();
const fresh = store.load();
assert.strictEqual(fresh.setupDone, false);
assert.strictEqual(fresh.settings.startDate, store.todayStr());
assert.ok(store.save(fresh));

reset();
storage[store.KEY] = {
  settings: { startDate: 'not-a-date', dailyMl: -20, degree: 999, bottleMl: 0, mode: 'other' },
  checkins: { bad: { drank: true }, '2026-12-01': { mood: 9, craving: 99, drank: 1 } },
  cravings: [{ ts: 'x', hour: 30, intensity: -3, drank: true }, null]
};
const cleaned = store.load();
assert.strictEqual(cleaned.settings.startDate, store.todayStr());
assert.strictEqual(cleaned.settings.dailyMl, 0);
assert.strictEqual(cleaned.settings.degree, 100);
assert.strictEqual(cleaned.settings.mode, 'quit');
assert.strictEqual(cleaned.checkins.bad, undefined);
assert.strictEqual(cleaned.checkins['2026-12-01'].mood, 4);
assert.strictEqual(cleaned.checkins['2026-12-01'].craving, 10);
assert.strictEqual(cleaned.checkins['2026-12-01'].drank, true);
assert.strictEqual(cleaned.cravings.length, 1);
assert.strictEqual(cleaned.cravings[0].hour, 23);
assert.strictEqual(cleaned.cravings[0].intensity, 0);

const start = '2026-12-19';
const now = new Date(2026, 11, 21, 12, 0, 0).getTime();
const st = store.stats({
  settings: Object.assign(store.defaultSettings(), { startDate: start, dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 50 }),
  checkins: { '2026-12-20': { drank: true, mood: 2, craving: 6 } },
  cravings: []
}, now);
assert.strictEqual(st.dayNumber, 3);
assert.strictEqual(st.drankDays, 1);
assert.strictEqual(st.soberDays, 2);
assert.ok(st.moneySaved > 0);

assert.strictEqual(store.validateSettings({ startDate: '2099-01-01', dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 10, mode: 'quit' }), '起始日不能晚于今天');
assert.strictEqual(store.validateSettings({ startDate: store.todayStr(), dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 10, mode: 'quit' }), '');

const futureSafe = store.stats({
  settings: Object.assign(store.defaultSettings(), { startDate: 'bogus' }),
  checkins: {},
  cravings: []
}, now);
assert.ok(futureSafe.dayNumber >= 1);
assert.ok(isFinite(futureSafe.moneySaved));

console.log('store tests passed');
