const assert = require('assert');
const fs = require('fs');
const path = require('path');
const logic = require('../utils/recordLogic.js');
const cloudLogic = require('../cloudfunctions/recordSync/logic.js');

const clientLogic = fs.readFileSync(path.join(__dirname, '../utils/recordLogic.js'), 'utf8');
const serverLogic = fs.readFileSync(path.join(__dirname, '../cloudfunctions/recordSync/logic.js'), 'utf8');
const legacyServerLogic = fs.readFileSync(path.join(__dirname, '../cloudfunctions/sync/logic.js'), 'utf8');
assert.strictEqual(clientLogic, serverLogic);
assert.strictEqual(clientLogic, legacyServerLogic);

const local = logic.sanitizeDoc({
  settings: { startDate: '2026-12-01', dailyMl: 100, wineName: '白酒' },
  checkins: { '2026-12-20': { mood: 3, craving: 2, drank: false, ts: 100 } },
  cravings: [{ ts: 1000, date: '2026-12-20', hour: 21, intensity: 6, scene: '应酬', drank: false }],
  setupDone: true,
  updatedAt: 100,
  settingsUpdatedAt: 100
});
const cloud = logic.sanitizeDoc({
  settings: { startDate: '2026-11-01', dailyMl: 80, wineName: '啤酒' },
  checkins: {
    '2026-12-20': { mood: 1, craving: 8, drank: true, ts: 200 },
    '2026-12-21': { mood: 4, craving: 1, drank: false, ts: 150 }
  },
  cravings: [{ ts: 2000, date: '2026-12-21', hour: 22, intensity: 4, scene: '睡前', drank: false }],
  setupDone: true,
  updatedAt: 200,
  settingsUpdatedAt: 200
});
const merged = logic.mergeDocs(local, cloud);
assert.strictEqual(merged.settings.wineName, '啤酒');
assert.strictEqual(merged.checkins['2026-12-20'].drank, true);
assert.ok(merged.checkins['2026-12-21']);
assert.strictEqual(merged.cravings.length, 2);
assert.strictEqual(merged.setupDone, true);

const deletedKey = logic.cravingKey(local.cravings[0]);
const afterDelete = logic.mergeDocs(
  logic.sanitizeDoc(Object.assign({}, local, { cravings: [], deletedCravings: { [deletedKey]: 3000 }, updatedAt: 300 })),
  local
);
assert.strictEqual(afterDelete.cravings.length, 0);

const emptyLocal = logic.sanitizeDoc({});
const restored = logic.mergeDocs(emptyLocal, cloud);
assert.strictEqual(restored.settings.wineName, '啤酒');
assert.strictEqual(restored.checkins['2026-12-21'].mood, 4);

const uploaded = logic.mergeDocs(local, logic.emptyDoc());
assert.strictEqual(uploaded.settings.wineName, '白酒');
assert.strictEqual(uploaded.cravings.length, 1);

assert.deepStrictEqual(cloudLogic.mergeDocs(local, cloud).checkins, merged.checkins);

['cloudfunctions/recordSync/index.js', 'cloudfunctions/sync/index.js'].forEach(file => {
  const syncFn = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.ok(syncFn.indexOf('getWXContext') >= 0, file + ' must read WX context');
  assert.ok(syncFn.indexOf('OPENID') >= 0, file + ' must use OPENID');
  assert.ok(syncFn.indexOf('event.openid') < 0, file + ' must not trust event.openid');
  assert.ok(syncFn.indexOf('event.OPENID') < 0, file + ' must not trust event.OPENID');
  assert.ok(syncFn.indexOf("COLLECTION = 'users'") >= 0, file + ' must use users collection');
  assert.ok(syncFn.indexOf('doc(openid)') >= 0, file + ' must key docs by openid');
});

['app.js', 'utils/sync.js', 'utils/store.js', 'pages/index/index.js', 'pages/records/records.js',
  'pages/sos/sos.js', 'pages/settings/settings.js', 'pages/setup/setup.js'].forEach(file => {
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.ok(text.indexOf('wx.cloud.database') < 0, file + ' must not touch database directly');
  assert.ok(!/getUserProfile|getUserInfo|button.*login|授权登录/.test(text), file + ' should not ask for login');
});

const storage = {};
const calls = [];
global.wx = {
  getStorageSync(key) { return storage[key]; },
  setStorageSync(key, val) { storage[key] = JSON.parse(JSON.stringify(val)); },
  removeStorageSync(key) { delete storage[key]; },
  cloud: {
    callFunction(opts) {
      calls.push(opts);
      if (opts.data.action === 'wipe') return opts.success({ result: { ok: true, wiped: true } });
      opts.success({
        result: {
          ok: true,
          data: {
            settings: { startDate: '2026-12-01', dailyMl: 120, degree: 52, bottleMl: 500, bottlePrice: 20, wineName: '云端酒', mode: 'quit', taperTargetMl: 50, reason: '云端理由' },
            checkins: { '2026-12-18': { mood: 2, craving: 3, drank: false, note: '', ts: 50 } },
            cravings: [],
            setupDone: true,
            updatedAt: 500,
            settingsUpdatedAt: 500,
            deletedCravings: {},
            theme: 'dark'
          }
        }
      });
    }
  }
};
global.getApp = () => ({ setTheme(theme) { storage.theme = theme; } });
global.getCurrentPages = () => [];

const store = require('../utils/store.js');
store.save({
  settings: store.defaultSettings(),
  checkins: {},
  cravings: [],
  setupDone: false
});
assert.strictEqual(store.load().setupDone, false);

const sync = require('../utils/sync.js');
sync.start().then(result => {
  assert.ok(result.ok);
  assert.strictEqual(calls[0].name, 'recordSync');
  assert.strictEqual(store.load().setupDone, true);
  assert.strictEqual(store.load().settings.wineName, '云端酒');
  assert.ok(store.load().checkins['2026-12-18']);
  assert.strictEqual(storage.theme, 'dark');

  wx.cloud.callFunction = opts => opts.fail({ errMsg: 'cloud down' });
  const before = JSON.stringify(store.load().checkins);
  return sync.syncNow().then(failResult => {
    assert.strictEqual(failResult.ok, false);
    assert.strictEqual(JSON.stringify(store.load().checkins), before);
    console.log('sync tests passed');
  });
}).catch(err => {
  console.error(err);
  process.exit(1);
});
