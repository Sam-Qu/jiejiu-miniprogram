// 无感登录 + 云同步：不弹登录、不取头像昵称。云函数用微信 OPENID 识别用户。
// 云开发失败时只记日志，本地记录继续可用。
const store = require('./store.js');
const logic = require('./recordLogic.js');

const WIPE_KEY = 'jiejiu_pending_wipe';
const WIPED_AT_KEY = 'jiejiu_wiped_at';
const EDITED_AFTER_WIPE_KEY = 'jiejiu_edited_after_wipe';
const listeners = [];
let started = false;
let timer = null;
let inflight = null;
let epoch = 0;
let localWriteSerial = 0;

function cloudReady() {
  return typeof wx !== 'undefined' && wx.cloud && typeof wx.cloud.callFunction === 'function';
}

function pendingWipe() {
  try { return !!wx.getStorageSync(WIPE_KEY); } catch (e) { return false; }
}

function setPendingWipe(on) {
  try {
    if (on) wx.setStorageSync(WIPE_KEY, 1);
    else wx.removeStorageSync(WIPE_KEY);
  } catch (e) {}
}

function wipedAt() {
  try {
    const n = Number(wx.getStorageSync(WIPED_AT_KEY));
    return isFinite(n) && n > 0 ? n : 0;
  } catch (e) {
    return 0;
  }
}

function setWipedAt(ts) {
  try { wx.setStorageSync(WIPED_AT_KEY, ts); } catch (e) {}
}

function editedAfterWipe() {
  try { return !!wx.getStorageSync(EDITED_AFTER_WIPE_KEY); } catch (e) { return false; }
}

function setEditedAfterWipe(on) {
  try {
    if (on) wx.setStorageSync(EDITED_AFTER_WIPE_KEY, 1);
    else wx.removeStorageSync(EDITED_AFTER_WIPE_KEY);
  } catch (e) {}
}

function savedAfterWipe() {
  const at = wipedAt();
  if (!at) return false;
  const d = store.load();
  return !!(d.setupDone && (d.settingsUpdatedAt || 0) > at);
}

function stripPreWipe(doc) {
  const at = wipedAt();
  const clean = logic.sanitizeDoc(doc);
  if (!at) return clean;
  const local = store.load();
  if ((clean.settingsUpdatedAt || 0) <= at) {
    clean.settings = local.settings;
    clean.settingsUpdatedAt = local.settingsUpdatedAt || 0;
    clean.setupDone = !!local.setupDone;
  }
  const checkins = {};
  Object.keys(clean.checkins || {}).forEach(day => {
    const item = clean.checkins[day];
    if (item && (item.ts || 0) > at) checkins[day] = item;
  });
  clean.checkins = checkins;
  clean.cravings = (clean.cravings || []).filter(item => item && (item.ts || 0) > at);
  return clean;
}

function onApplied(fn) {
  if (typeof fn === 'function') listeners.push(fn);
  return function off() {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

function notify() {
  listeners.slice().forEach(fn => {
    try { fn(); } catch (e) {}
  });
}

function currentTheme() {
  try {
    const t = wx.getStorageSync('theme');
    return t === 'dark' || t === 'light' ? t : '';
  } catch (e) {
    return '';
  }
}

function localPayload() {
  const d = store.load();
  return logic.sanitizeDoc({
    settings: d.settings,
    checkins: d.checkins,
    cravings: d.cravings,
    setupDone: d.setupDone,
    updatedAt: d.updatedAt,
    settingsUpdatedAt: d.settingsUpdatedAt,
    deletedCravings: d.deletedCravings,
    theme: currentTheme()
  });
}

function applyRemote(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const doc = stripPreWipe(payload);
  store.replaceFromCloud(doc);
  if (doc.theme) {
    try {
      const app = typeof getApp === 'function' ? getApp() : null;
      if (app && typeof app.setTheme === 'function') app.setTheme(doc.theme, { silent: true });
      else wx.setStorageSync('theme', doc.theme);
    } catch (e) {}
  }
  notify();
  refreshCurrentPage();
  return true;
}

function refreshCurrentPage() {
  try {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const page = pages && pages[pages.length - 1];
    if (!page) return;
    if (typeof page.onCloudData === 'function') page.onCloudData();
    else if (typeof page.refresh === 'function') page.refresh();
  } catch (e) {}
}

function callSync(data) {
  return new Promise(resolve => {
    if (!cloudReady()) return resolve({ ok: false, error: 'cloud-unavailable' });
    try {
      wx.cloud.callFunction({
        name: 'recordSync',
        data: data,
        success: res => resolve((res && res.result) || { ok: false, error: 'empty-result' }),
        fail: err => resolve({ ok: false, error: (err && err.errMsg) || 'call-failed' })
      });
    } catch (e) {
      resolve({ ok: false, error: 'call-failed' });
    }
  });
}

function runExclusive(task) {
  const run = () => Promise.resolve().then(task);
  const next = (inflight || Promise.resolve()).then(run, run).then(result => {
    if (inflight === next) inflight = null;
    return result;
  }, err => {
    if (inflight === next) inflight = null;
    return { ok: false, error: (err && err.message) || 'sync-failed' };
  });
  inflight = next;
  return next;
}

function clearLocalRecords() {
  try { wx.removeStorageSync(store.KEY); } catch (e) {}
}

async function wipeCloud() {
  const wiped = await callSync({ action: 'wipe' });
  if (!(wiped && wiped.ok)) return wiped || { ok: false, error: 'wipe-failed' };
  const pulled = await callSync({ action: 'pull' });
  if (!(pulled && pulled.ok)) return pulled || { ok: false, error: 'pull-failed' };
  if (pulled.data && logic.hasUserData(pulled.data)) {
    return { ok: false, error: 'cloud-still-has-data' };
  }
  return wiped;
}

function syncNow() {
  return runExclusive(async () => {
    const startedEpoch = epoch;
    if (pendingWipe()) {
      const wiped = await wipeCloud();
      if (!(wiped && wiped.ok)) return wiped;
      if (startedEpoch !== epoch) return wiped;
      setPendingWipe(false);
      if (!savedAfterWipe()) clearLocalRecords();
      if (!logic.hasUserData(localPayload())) return wiped;
    }
    const result = await callSync({ action: 'sync', payload: localPayload() });
    if (startedEpoch !== epoch || pendingWipe()) return result || { ok: false, error: 'stale-sync' };
    if (result && result.ok && result.wiped) {
      if (!savedAfterWipe()) clearLocalRecords();
      notify();
      refreshCurrentPage();
      return result;
    }
    if (result && result.ok && result.data) applyRemote(result.data);
    return result || { ok: false, error: 'sync-failed' };
  });
}

function schedulePush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    syncNow();
  }, 400);
}

function start() {
  if (started) return syncNow();
  started = true;
  store.setAfterSaveHook(() => {
    localWriteSerial += 1;
    schedulePush();
  });
  return syncNow();
}

function wipe() {
  epoch += 1;
  const writesAtStart = localWriteSerial;
  setWipedAt(Date.now());
  setEditedAfterWipe(false);
  setPendingWipe(true);
  clearLocalRecords();
  notify();
  refreshCurrentPage();
  return runExclusive(async () => {
    const result = await wipeCloud();
    if (result && result.ok) {
      setPendingWipe(false);
      // 清空还没结束时如果已经重新保存，不能再把这次保存删掉。
      if (localWriteSerial === writesAtStart) clearLocalRecords();
    }
    notify();
    refreshCurrentPage();
    return result || { ok: false };
  });
}

module.exports = {
  start, syncNow, schedulePush, wipe, onApplied, cloudReady, pendingWipe, wipedAt, editedAfterWipe, setEditedAfterWipe
};
