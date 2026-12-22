const assert = require('assert');

const RealDate = Date;
let now = new RealDate(2026, 11, 23, 6, 3, 55).getTime();
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};

const storage = {};
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync(k) { delete storage[k]; }
};

function fresh() {
  ['../utils/store.js', '../utils/sync.js', '../utils/recordLogic.js'].forEach(p => {
    delete require.cache[require.resolve(p)];
  });
  Object.keys(storage).forEach(k => delete storage[k]);
}

function clockOf(st) {
  return st.totalDays + '天 ' + String(st.hours % 24).padStart(2, '0') + ':' + String(st.mins).padStart(2, '0') + ':' + String(st.secs).padStart(2, '0');
}

fresh();
let store = require('../utils/store.js');

// 今天起始日，刚保存，计时接近 0。
let d = store.load();
d.settings = Object.assign({}, d.settings, { startDate: '2026-12-23', bottlePrice: 100, dailyMl: 100, bottleMl: 500, degree: 52 });
d.setupDone = true;
store.save(d, { settings: true });
let saved = store.load();
assert.ok(saved.settings.startAt > 0, 'today start should record save moment');
let st = store.stats(saved, now);
assert.strictEqual(st.dayNumber, 1);
assert.strictEqual(clockOf(st), '0天 00:00:00');
assert.strictEqual(st.moneySaved, 0);
assert.strictEqual(st.frac, 0);

// 之后只改价格再保存，计时不归零。
const firstStartAt = saved.settings.startAt;
now += 2 * 3600000;
saved.settings.bottlePrice = 200;
store.save(saved, { settings: true });
saved = store.load();
assert.strictEqual(saved.settings.startAt, firstStartAt, 'price save must keep start moment');
st = store.stats(saved, now);
assert.strictEqual(clockOf(st), '0天 02:00:00');
assert.ok(st.moneySaved > 0);
assert.strictEqual(st.dayNumber, 1);

// 起始日是过去日期时，仍从那天 0 点算。
saved.settings.startDate = '2026-12-21';
store.save(saved, { settings: true });
saved = store.load();
assert.ok(!saved.settings.startAt, 'past start date should count from midnight');
st = store.stats(saved, now);
const midnight = new RealDate(2026, 11, 21, 0, 0, 0).getTime();
assert.strictEqual(st.dayNumber, 3);
assert.strictEqual(st.hours, Math.floor((now - midnight) / 3600000));
assert.ok(clockOf(st).indexOf('0天 00:00:00') !== 0);

// 已有用户没有开始时刻时，仍按起始日 0 点计算。
now = new RealDate(2026, 11, 23, 6, 3, 55).getTime();
fresh();
store = require('../utils/store.js');
storage.jiejiu_data_v1 = {
  settings: Object.assign(store.defaultSettings(), { startDate: '2026-12-23', bottlePrice: 100 }),
  checkins: {},
  cravings: [],
  setupDone: true,
  updatedAt: now,
  settingsUpdatedAt: now
};
const legacy = store.load();
assert.ok(!legacy.settings.startAt);
st = store.stats(legacy, now);
assert.strictEqual(st.dayNumber, 1);
assert.strictEqual(clockOf(st), '0天 06:03:55');
legacy.settings.bottlePrice = 180;
store.save(legacy, { settings: true });
assert.ok(!store.load().settings.startAt, 'legacy save must not invent a new start moment');
assert.strictEqual(clockOf(store.stats(store.load(), now)), '0天 06:03:55');

// 清空后再保存，起始日是今天，从这次保存时刻开始。
fresh();
store = require('../utils/store.js');
const sync = require('../utils/sync.js');
d = store.load();
d.settings = Object.assign({}, d.settings, { startDate: '2026-12-22', bottlePrice: 100 });
d.setupDone = true;
store.save(d, { settings: true });
const oldStartAt = store.load().settings.startAt;
assert.ok(!oldStartAt, 'past start should not store today save moment');
now = new RealDate(2026, 11, 23, 6, 10, 0).getTime();
sync.wipe();
assert.ok(!store.load().settings.startAt);
now += 5000;
const again = store.load();
again.settings = Object.assign({}, again.settings, { startDate: '2026-12-23', bottlePrice: 200 });
again.setupDone = true;
store.save(again, { settings: true });
const restarted = store.load();
assert.strictEqual(restarted.settings.startAt, now);
st = store.stats(restarted, now);
assert.strictEqual(st.dayNumber, 1);
assert.strictEqual(clockOf(st), '0天 00:00:00');

// 云端旧记录没有开始时刻时，不能把本机刚记下的开始时刻抹掉。
const logic = require('../utils/recordLogic.js');
const localDoc = {
  settings: restarted.settings,
  checkins: {},
  cravings: [],
  setupDone: true,
  updatedAt: now,
  settingsUpdatedAt: now
};
const cloudDoc = {
  settings: Object.assign({}, restarted.settings, { bottlePrice: 200 }),
  checkins: {},
  cravings: [],
  setupDone: true,
  updatedAt: now + 1000,
  settingsUpdatedAt: now + 1000
};
delete cloudDoc.settings.startAt;
const merged = logic.mergeDocs(localDoc, cloudDoc);
assert.strictEqual(merged.settings.startAt, restarted.settings.startAt, 'merge must keep local start moment');

console.log('home timer checks passed');
