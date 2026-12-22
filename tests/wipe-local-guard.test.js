const assert = require('assert');

const RealDate = Date;
let now = new RealDate('2026-12-23T04:10:00Z').getTime();
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
};

const OLD = {
  settings: {
    startDate: '2026-12-22', dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 100,
    wineName: '', mode: 'quit', taperTargetMl: 50, reason: '为了身体，为了家人，也为了自己说了算。'
  },
  checkins: {
    '2026-12-21': { mood: 3, craving: 2, drank: false, note: '', ts: new RealDate('2026-12-21T12:00:00Z').getTime() },
    '2026-12-23': { mood: 2, craving: 1, drank: false, note: '', ts: new RealDate('2026-12-23T03:50:00Z').getTime() }
  },
  cravings: [{ ts: new RealDate('2026-12-22T15:00:00Z').getTime(), date: '2026-12-22', hour: 15, intensity: 6, scene: 'SOS', drank: false }],
  setupDone: true,
  updatedAt: new RealDate('2026-12-23T04:02:57Z').getTime(),
  settingsUpdatedAt: new RealDate('2026-12-23T03:56:19Z').getTime(),
  deletedCravings: {},
  theme: ''
};

function loadFresh() {
  ['../utils/store.js', '../utils/sync.js', '../utils/recordLogic.js', '../pages/settings/settings.js', '../pages/setup/setup.js'].forEach(p => {
    delete require.cache[require.resolve(p)];
  });
}

function makeCloud(kind) {
  let cloud = JSON.parse(JSON.stringify(OLD));
  return {
    get() { return cloud; },
    set(next) { cloud = next; },
    handle(opts) {
      const logic = require('../utils/recordLogic.js');
      const action = opts.data.action;
      if (kind === 'old') {
        if (action === 'wipe') { cloud = null; return opts.success({ result: { ok: true, wiped: true } }); }
        if (action === 'pull') return opts.success({ result: { ok: true, data: cloud } });
        const local = logic.sanitizeDoc(opts.data.payload);
        const remote = cloud ? logic.sanitizeDoc(cloud) : logic.emptyDoc();
        const merged = logic.mergeDocs(local, remote);
        merged.updatedAt = Date.now();
        cloud = merged;
        return opts.success({ result: { ok: true, data: merged } });
      }
      if (action === 'wipe') {
        cloud = { wiped: true, wipedAt: Date.now() };
        return opts.success({ result: { ok: true, wiped: true, wipedAt: cloud.wipedAt } });
      }
      if (action === 'pull') {
        if (cloud && cloud.wiped) return opts.success({ result: { ok: true, wiped: true, data: null } });
        return opts.success({ result: { ok: true, data: cloud } });
      }
      const local = logic.sanitizeDoc(opts.data.payload);
      if (cloud && cloud.wiped && (local.updatedAt || 0) <= (cloud.wipedAt || 0)) {
        return opts.success({ result: { ok: true, wiped: true, data: logic.emptyDoc() } });
      }
      const remote = cloud && !cloud.wiped ? logic.sanitizeDoc(cloud) : logic.emptyDoc();
      const merged = logic.mergeDocs(local, remote);
      merged.updatedAt = Date.now();
      cloud = merged;
      return opts.success({ result: { ok: true, data: merged } });
    }
  };
}

function bind(storage, cloud) {
  global.wx = {
    getStorageSync(k) { return storage[k]; },
    setStorageSync(k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync(k) { delete storage[k]; },
    showToast() {},
    showModal(opts) { opts.success({ confirm: true }); },
    switchTab() {},
    cloud: { callFunction(opts) { cloud.handle(opts); } }
  };
  global.getApp = () => ({ globalData: { theme: 'light' }, setTheme() {} });
  global.getCurrentPages = () => [];
  global.Behavior = (obj) => obj;
}

function assertClean(store, label) {
  const d = store.load();
  assert.strictEqual(d.settings.startDate, '2026-12-23', label + ' startDate');
  assert.notStrictEqual(d.settings.bottlePrice, 100, label + ' price');
  assert.deepStrictEqual(d.checkins, {}, label + ' checkins');
  assert.deepStrictEqual(d.cravings, [], label + ' cravings');
}

async function scenario(kind) {
  const storage = {};
  const other = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  let store = require('../utils/store.js');
  let sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  other.jiejiu_data_v1 = JSON.parse(JSON.stringify(store.load()));

  await sync.start();
  await sync.wipe();
  assert.ok(storage.jiejiu_wiped_at, kind + ' wipe time must be stored');
  const wipedAt = storage.jiejiu_wiped_at;

  now += 1000;
  const saved = store.load();
  saved.settings = Object.assign({}, saved.settings, { startDate: '2026-12-23', bottlePrice: 0 });
  saved.setupDone = true;
  store.save(saved, { settings: true });
  assert.strictEqual(store.load().settings.startDate, '2026-12-23');

  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' save then sync');
  assert.strictEqual(store.load().settings.bottlePrice, 0, kind + ' new price kept');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' old checkins stayed away');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' old cravings stayed away');
  assert.strictEqual(storage.jiejiu_wiped_at, wipedAt, kind + ' wipe time survived sync');

  // 重新打开小程序：内存状态清空，本机存储还在。
  loadFresh();
  bind(storage, cloud);
  store = require('../utils/store.js');
  sync = require('../utils/sync.js');
  await sync.start();
  assert.strictEqual(storage.jiejiu_wiped_at, wipedAt, kind + ' wipe time survived restart');
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' restart');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' restart checkins');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' restart cravings');

  // 另一份本机存储把清空前的旧记录写回云端。
  cloud.set(JSON.parse(JSON.stringify(other.jiejiu_data_v1)));
  now += 1000;
  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' other device');
  assert.strictEqual(store.load().settings.bottlePrice, 0, kind + ' other device price');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' other device checkins');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' other device cravings');
  assert.strictEqual(store.load().setupDone, true, kind + ' new setup kept');
}

async function staleFormSave(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  let pageDef = null;
  global.Page = (def) => { pageDef = def; };
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  require('../pages/settings/settings.js');
  const page = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.keys(patch).forEach(k => { this.data[k] = patch[k]; }); },
    syncTheme() {}
  });
  global.getCurrentPages = () => [page];
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  // 清空后页面表单仍停在旧值。
  page.data.s = Object.assign({}, page.data.s, { startDate: '2026-12-22', bottlePrice: 100 });
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' stale form must not save old start date');
  cloud.set(JSON.parse(JSON.stringify(OLD)));
  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' stale save then old cloud');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' stale save checkins');
}

function openSettings(store) {
  let pageDef = null;
  global.Page = (def) => { pageDef = def; };
  require('../pages/settings/settings.js');
  const page = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.keys(patch).forEach(k => { this.data[k] = patch[k]; }); },
    syncTheme() {}
  });
  global.getCurrentPages = () => [page];
  page.onShow();
  return page;
}

async function directSaveAfterClear(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  const page = openSettings(store);
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' direct save after clear');
  assert.strictEqual(page.data.s.startDate, '2026-12-23', kind + ' direct save form');
}

async function echoedInputSave(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  const old = JSON.parse(JSON.stringify(OLD));
  old.settings.bottlePrice = 200;
  store.save(old, { settings: true });
  const page = openSettings(store);
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  // 清空后表单仍是旧值。价格输入框再次带出 200，数值没有改。
  page.data.s = Object.assign({}, page.data.s, { startDate: '2026-12-22', bottlePrice: 200 });
  page.numField({ currentTarget: { dataset: { k: 'bottlePrice' } }, detail: { value: '200' } });
  page.numField({ currentTarget: { dataset: { k: 'degree' } }, detail: { value: '52' } });
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' echoed input must not save old start date');
  assert.strictEqual(store.load().settings.bottlePrice, 200, kind + ' echoed price kept');
  assert.strictEqual(page.data.s.startDate, '2026-12-23', kind + ' echoed input form');
  cloud.set(JSON.parse(JSON.stringify(old)));
  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' echoed save then old cloud');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' echoed save checkins');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' echoed save cravings');
}

async function priceEditKeepsToday(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  const page = openSettings(store);
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  page.data.s = Object.assign({}, page.data.s, { startDate: '2026-12-22', bottlePrice: 100 });
  page.numField({ currentTarget: { dataset: { k: 'bottlePrice' } }, detail: { value: '200' } });
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' price edit keeps today');
  assert.strictEqual(store.load().settings.bottlePrice, 200, kind + ' price edit kept');
}

async function explicitStartDateSave(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  const page = openSettings(store);
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  page.dateChange({ detail: { value: '2026-12-20' } });
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-20', kind + ' explicit start date kept');
}

async function setupStaleConfirm(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  global.wx.switchTab = () => {};
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  await sync.start();
  await sync.wipe();
  let pageDef = null;
  global.Page = (def) => { pageDef = def; };
  require('../pages/setup/setup.js');
  const page = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.keys(patch).forEach(k => { this.data[k] = patch[k]; }); },
    syncTheme() {}
  });
  page.onLoad();
  page.data.s = Object.assign({}, page.data.s, { startDate: '2026-12-22', bottlePrice: 200 });
  now += 1000;
  page.confirm();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' setup stale confirm');
}

async function newerCloudStartDate(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  await sync.start();
  await sync.wipe();
  now += 1000;
  const saved = store.load();
  saved.settings = Object.assign({}, saved.settings, { startDate: '2026-12-23', bottlePrice: 200 });
  saved.setupDone = true;
  store.save(saved, { settings: true });
  const incoming = JSON.parse(JSON.stringify(OLD));
  incoming.settings.bottlePrice = 200;
  incoming.settingsUpdatedAt = Date.now() + 5000;
  incoming.updatedAt = Date.now() + 5000;
  cloud.set(incoming);
  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' newer cloud must not restore pre-wipe start date');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' newer cloud checkins');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' newer cloud cravings');
}

async function secondWipeKeepsOriginalStart(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  const old = JSON.parse(JSON.stringify(OLD));
  old.settings.bottlePrice = 200;
  store.save(old, { settings: true });
  await sync.start();
  await sync.wipe();
  assert.strictEqual(storage.jiejiu_pre_wipe_start, '2026-12-22', kind + ' first wipe records original start');
  now += 1000;
  await sync.wipe();
  assert.strictEqual(storage.jiejiu_pre_wipe_start, '2026-12-22', kind + ' second wipe must keep original start');
  now += 1000;
  const saved = store.load();
  saved.settings = Object.assign({}, saved.settings, { startDate: '2026-12-23', bottlePrice: 0 });
  saved.setupDone = true;
  store.save(saved, { settings: true });
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' save after second wipe');
  const incoming = JSON.parse(JSON.stringify(old));
  incoming.settingsUpdatedAt = Date.now() + 5000;
  incoming.updatedAt = Date.now() + 5000;
  cloud.set(incoming);
  await sync.syncNow();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' newer cloud after second wipe');
  assert.deepStrictEqual(store.load().checkins, {}, kind + ' second wipe checkins');
  assert.deepStrictEqual(store.load().cravings, [], kind + ' second wipe cravings');
}

async function unchangedDateChangeSave(kind) {
  const storage = {};
  const cloud = makeCloud(kind);
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  const old = JSON.parse(JSON.stringify(OLD));
  old.settings.bottlePrice = 200;
  store.save(old, { settings: true });
  const page = openSettings(store);
  await sync.start();
  page.onShow();
  page.resetAll();
  await new Promise(r => setTimeout(r, 20));
  // 清空后表单仍显示 22 日。选择器确认时带回同一个 22 日，用户没有改起始日。
  page.data.s = Object.assign({}, page.data.s, { startDate: '2026-12-22', bottlePrice: 200 });
  page.dateChange({ detail: { value: '2026-12-22' } });
  now += 1000;
  page.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', kind + ' unchanged date change must not save 22');
  assert.strictEqual(page.data.s.startDate, '2026-12-23', kind + ' unchanged date change form');
}

async function pendingWipeKeepsSave() {
  const storage = {};
  let failWipe = true;
  const cloud = makeCloud('old');
  const raw = cloud.handle;
  cloud.handle = (opts) => {
    if (failWipe && opts.data.action === 'wipe') return opts.success({ result: { ok: false, error: 'wipe-failed' } });
    return raw(opts);
  };
  bind(storage, cloud);
  loadFresh();
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save(JSON.parse(JSON.stringify(OLD)), { settings: true });
  await sync.start();
  await sync.wipe();
  assert.strictEqual(sync.pendingWipe(), true);
  now += 1000;
  const saved = store.load();
  saved.settings = Object.assign({}, saved.settings, { startDate: '2026-12-23', bottlePrice: 0 });
  saved.setupDone = true;
  store.save(saved, { settings: true });
  failWipe = false;
  await sync.syncNow();
  assert.strictEqual(store.load().setupDone, true, 'retry wipe must keep the post-clear save');
  assert.strictEqual(store.load().settings.startDate, '2026-12-23');
}

(async () => {
  await scenario('old');
  now = new RealDate('2026-12-23T04:10:00Z').getTime();
  await scenario('new');
  now = new RealDate('2026-12-23T04:16:00Z').getTime();
  await staleFormSave('old');
  now = new RealDate('2026-12-23T04:16:00Z').getTime();
  await staleFormSave('new');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await directSaveAfterClear('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await directSaveAfterClear('new');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await echoedInputSave('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await echoedInputSave('new');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await priceEditKeepsToday('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await priceEditKeepsToday('new');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await explicitStartDateSave('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await setupStaleConfirm('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await setupStaleConfirm('new');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await newerCloudStartDate('old');
  now = new RealDate('2026-12-23T04:32:00Z').getTime();
  await newerCloudStartDate('new');
  now = new RealDate('2026-12-23T04:40:00Z').getTime();
  await secondWipeKeepsOriginalStart('old');
  now = new RealDate('2026-12-23T04:40:00Z').getTime();
  await secondWipeKeepsOriginalStart('new');
  now = new RealDate('2026-12-23T04:40:00Z').getTime();
  await unchangedDateChangeSave('old');
  now = new RealDate('2026-12-23T04:40:00Z').getTime();
  await unchangedDateChangeSave('new');
  now = new RealDate('2026-12-23T04:16:00Z').getTime();
  await pendingWipeKeepsSave();
  console.log('wipe local guard checks passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
