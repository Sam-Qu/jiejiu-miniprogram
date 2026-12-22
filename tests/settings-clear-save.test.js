const assert = require('assert');
const RealDate = Date;
const fixed = new RealDate('2026-12-23T12:00:00Z').getTime();
global.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [fixed])); }
  static now() { return fixed; }
};

const storage = {};
let cloud = {
  settings: { startDate: '2026-12-22', dailyMl: 100, degree: 52, bottleMl: 500, bottlePrice: 50, wineName: '', mode: 'quit', taperTargetMl: 50, reason: '旧理由' },
  checkins: {},
  cravings: [],
  setupDone: true,
  updatedAt: fixed - 5000,
  settingsUpdatedAt: fixed - 5000,
  deletedCravings: {},
  theme: ''
};
const delayed = [];
global.wx = {
  getStorageSync(k) { return storage[k]; },
  setStorageSync(k, v) { storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync(k) { delete storage[k]; },
  showToast() {},
  showModal(opts) { opts.success({ confirm: true }); },
  switchTab() {},
  cloud: { callFunction(opts) { delayed.push(opts); } }
};
global.getApp = () => ({ globalData: { theme: 'light' }, setTheme() {} });
let pageInst = null;
global.getCurrentPages = () => [pageInst];
global.Behavior = (obj) => obj;
let pageDef = null;
global.Page = (def) => { pageDef = def; };

function finish(opts) {
  if (opts.data.action === 'wipe') return opts.success({ result: { ok: true, wiped: true, wipedAt: fixed } });
  if (opts.data.action === 'pull') return opts.success({ result: { ok: true, data: null } });
  const logic = require('../utils/recordLogic.js');
  const merged = logic.mergeDocs(opts.data.payload || {}, cloud || logic.emptyDoc());
  if (logic.hasUserData(merged)) cloud = merged;
  opts.success({ result: { ok: true, data: merged } });
}

async function drain() {
  for (let n = 0; n < 40; n++) {
    while (delayed.length) finish(delayed.shift());
    await Promise.resolve();
  }
}

(async () => {
  const store = require('../utils/store.js');
  const sync = require('../utils/sync.js');
  store.save({
    settings: Object.assign(store.defaultSettings(), { startDate: '2026-12-22', bottlePrice: 50 }),
    checkins: {},
    cravings: [],
    setupDone: true
  }, { settings: true });
  require('../pages/settings/settings.js');
  pageInst = Object.assign({}, pageDef, {
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.keys(patch).forEach(k => { this.data[k] = patch[k]; }); },
    syncTheme() {}
  });

  const started = sync.start();
  await drain();
  await started;
  pageInst.onShow();
  assert.strictEqual(pageInst.data.s.startDate, '2026-12-22');

  pageInst.resetAll();
  await Promise.resolve();
  await Promise.resolve();
  assert.strictEqual(store.todayStr(), '2026-12-23');
  assert.strictEqual(pageInst.data.s.startDate, '2026-12-23');

  pageInst.save();
  assert.strictEqual(store.load().settings.startDate, '2026-12-23', 'save during wipe must keep today');

  await drain();
  await new Promise(r => setTimeout(r, 450));
  await drain();

  assert.strictEqual(store.load().settings.startDate, '2026-12-23', 'start date must not return to 2026-12-22');
  assert.strictEqual(pageInst.data.s.startDate, '2026-12-23');
  assert.notStrictEqual(store.load().settings.startDate, '2026-12-22');
  console.log('settings clear save checks passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
