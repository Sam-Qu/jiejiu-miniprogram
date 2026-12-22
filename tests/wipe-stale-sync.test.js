const assert = require('assert');
const storePath = require.resolve('../utils/store.js');
const syncPath = require.resolve('../utils/sync.js');
delete require.cache[storePath];
delete require.cache[syncPath];

const storage = {};
let pendingSync = null;
global.wx = {
  getStorageSync(key) { return storage[key]; },
  setStorageSync(key, val) { storage[key] = JSON.parse(JSON.stringify(val)); },
  removeStorageSync(key) { delete storage[key]; },
  cloud: {
    callFunction(opts) {
      if (opts.data.action === 'wipe') return opts.success({ result: { ok: true, wiped: true } });
      if (opts.data.action === 'pull') return opts.success({ result: { ok: true, data: null } });
      pendingSync = opts;
    }
  }
};
global.getApp = () => ({ setTheme() {} });
global.getCurrentPages = () => [];

const store = require('../utils/store.js');
const sync = require('../utils/sync.js');
store.save({
  settings: Object.assign(store.defaultSettings(), { startDate: '2026-12-22', bottlePrice: 50 }),
  checkins: { '2026-12-22': { mood: 3, craving: 1, drank: false, ts: 1 } },
  cravings: [],
  setupDone: true
}, { settings: true });

const started = sync.start();
Promise.resolve().then(() => {
  assert.ok(pendingSync, 'sync should be in flight before wipe');
  const wiped = sync.wipe();
  const cleared = store.load();
  assert.strictEqual(cleared.setupDone, false);
  assert.strictEqual(cleared.settings.bottlePrice, 0);
  assert.strictEqual(cleared.settings.startDate, store.todayStr());
  assert.deepStrictEqual(cleared.checkins, {});

  pendingSync.success({
    result: {
      ok: true,
      data: {
        settings: { startDate: '2026-12-22', dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 50, wineName: '', mode: 'quit', taperTargetMl: 50, reason: '旧理由' },
        checkins: { '2026-12-22': { mood: 3, craving: 1, drank: false, note: '', ts: 1 } },
        cravings: [],
        setupDone: true,
        updatedAt: 9,
        settingsUpdatedAt: 9,
        deletedCravings: {},
        theme: ''
      }
    }
  });
  return Promise.all([started, wiped]);
}).then(() => {
  const d = store.load();
  assert.strictEqual(d.setupDone, false, 'late sync must not restore setup');
  assert.strictEqual(d.settings.startDate, store.todayStr(), 'late sync must not restore old start date');
  assert.strictEqual(d.settings.bottlePrice, 0, 'late sync must not restore old price');
  assert.deepStrictEqual(d.checkins, {});
  assert.strictEqual(sync.pendingWipe(), false);
  console.log('wipe stale sync checks passed');
}).catch(err => {
  console.error(err);
  process.exit(1);
});
